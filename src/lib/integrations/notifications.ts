import webpush from "web-push";
import { formatLocalTimeHHMM, isWithinQuietHours } from "@/lib/date-utils";
import type { NivaRepository } from "@/lib/db/types";
import type {
  NotificationChannel,
  NotificationPreferences,
  UserProfile,
} from "@/lib/types";
import {
  resolveEmailConfig,
  resolveTelephonyConfig,
  resolveTtsConfig,
  resolveWebPushConfig,
} from "./status";

export interface DispatchResult {
  ok: boolean;
  status:
    | "sent"
    | "failed"
    | "skipped_paused"
    | "skipped_quiet_hours"
    | "skipped_limit"
    | "unconfigured"
    | "opted_out";
  message: string;
  provider?: string;
}

function isChannelConsented(
  prefs: NotificationPreferences,
  channel: NotificationChannel
): boolean {
  switch (channel) {
    case "in_app":
      return prefs.inAppEnabled;
    case "browser":
      return prefs.browserEnabled;
    case "email_reminders":
      return prefs.emailRemindersEnabled;
    case "ai_emails":
      return prefs.aiEmailsEnabled;
    case "voice_messages":
      return prefs.voiceMessagesEnabled;
    case "automated_calls":
      return prefs.automatedCallsEnabled;
    case "morning_checkin":
      return prefs.morningCheckinEnabled;
    case "evening_checkin":
      return prefs.eveningCheckinEnabled;
    case "weekly_summary":
      return prefs.weeklySummaryEnabled;
    default:
      return false;
  }
}

export async function checkNotificationGuardrails(
  repo: NivaRepository,
  profile: UserProfile,
  prefs: NotificationPreferences,
  channel: NotificationChannel,
  options: { ignoreQuietHours?: boolean; ignoreOptOutForTest?: boolean } = {}
): Promise<DispatchResult | null> {
  if (prefs.pauseAllReminders) {
    return {
      ok: false,
      status: "skipped_paused",
      message: "All reminders are currently paused. Resume reminders in Notification Control Centre to send.",
    };
  }

  if (!options.ignoreOptOutForTest && !isChannelConsented(prefs, channel)) {
    return {
      ok: false,
      status: "opted_out",
      message: `Channel "${channel}" is turned off. Explicit opt-in is required before sending.`,
    };
  }

  if (!options.ignoreQuietHours) {
    const nowHHMM = formatLocalTimeHHMM(new Date(), profile.timezone);
    if (isWithinQuietHours(nowHHMM, prefs.quietHoursStart, prefs.quietHoursEnd)) {
      return {
        ok: false,
        status: "skipped_quiet_hours",
        message: `Skipped due to quiet hours (${prefs.quietHoursStart}–${prefs.quietHoursEnd} ${profile.timezone}).`,
      };
    }
  }

  if (channel === "automated_calls") {
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const [dailyCount, weeklyCount] = await Promise.all([
      repo.countSentCallsSince(profile.userId, dayAgo),
      repo.countSentCallsSince(profile.userId, weekAgo),
    ]);
    if (dailyCount >= prefs.dailyCallLimit || weeklyCount >= prefs.weeklyCallLimit) {
      return {
        ok: false,
        status: "skipped_limit",
        message: `Automated call limit reached (${dailyCount}/${prefs.dailyCallLimit} today, ${weeklyCount}/${prefs.weeklyCallLimit} this week).`,
      };
    }
  }

  return null;
}

export async function sendEmailNotification(
  repo: NivaRepository,
  profile: UserProfile,
  prefs: NotificationPreferences,
  params: {
    channel: "email_reminders" | "ai_emails" | "weekly_summary";
    eventType: string;
    subject: string;
    textBody: string;
    htmlBody?: string;
    ignoreQuietHours?: boolean;
  }
): Promise<DispatchResult> {
  const guard = await checkNotificationGuardrails(repo, profile, prefs, params.channel, {
    ignoreQuietHours: params.ignoreQuietHours,
  });
  if (guard) {
    await repo.addNotificationLog(profile.userId, {
      channel: params.channel,
      eventType: params.eventType,
      status: guard.status,
      recipient: profile.email,
      messagePreview: params.subject,
      errorMessage: guard.message,
    });
    return guard;
  }

  const emailCfg = resolveEmailConfig();
  if (!emailCfg.configured) {
    const msg = `Email provider is disconnected. Missing env: ${emailCfg.missingEnv.join(", ")}`;
    await repo.addNotificationLog(profile.userId, {
      channel: params.channel,
      eventType: params.eventType,
      status: "unconfigured",
      recipient: profile.email,
      messagePreview: params.subject,
      errorMessage: msg,
    });
    return { ok: false, status: "unconfigured", message: msg, provider: emailCfg.provider };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${emailCfg.apiKey}`,
      },
      body: JSON.stringify({
        from: emailCfg.from,
        to: [profile.email],
        subject: params.subject,
        text: params.textBody,
        html: params.htmlBody,
      }),
    });

    if (!res.ok) {
      const errTxt = await res.text();
      const msg = `Email provider returned ${res.status}: ${errTxt.slice(0, 200)}`;
      await repo.addNotificationLog(profile.userId, {
        channel: params.channel,
        eventType: params.eventType,
        status: "failed",
        recipient: profile.email,
        messagePreview: params.subject,
        errorMessage: msg,
      });
      return { ok: false, status: "failed", message: msg, provider: emailCfg.provider };
    }

    await repo.addNotificationLog(profile.userId, {
      channel: params.channel,
      eventType: params.eventType,
      status: "sent",
      recipient: profile.email,
      messagePreview: params.subject,
      errorMessage: "",
    });
    return {
      ok: true,
      status: "sent",
      message: `Email sent to ${profile.email} via ${emailCfg.provider}.`,
      provider: emailCfg.provider,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Email dispatch failed";
    await repo.addNotificationLog(profile.userId, {
      channel: params.channel,
      eventType: params.eventType,
      status: "failed",
      recipient: profile.email,
      messagePreview: params.subject,
      errorMessage: msg,
    });
    return { ok: false, status: "failed", message: msg, provider: emailCfg.provider };
  }
}

export async function sendWebPushNotification(
  repo: NivaRepository,
  profile: UserProfile,
  prefs: NotificationPreferences,
  params: { title: string; body: string; url?: string; eventType?: string; ignoreQuietHours?: boolean }
): Promise<DispatchResult> {
  const guard = await checkNotificationGuardrails(repo, profile, prefs, "browser", {
    ignoreQuietHours: params.ignoreQuietHours,
  });
  if (guard) {
    await repo.addNotificationLog(profile.userId, {
      channel: "browser",
      eventType: params.eventType || "push_reminder",
      status: guard.status,
      recipient: "browser",
      messagePreview: params.title,
      errorMessage: guard.message,
    });
    return guard;
  }

  const pushCfg = resolveWebPushConfig();
  if (!pushCfg.configured) {
    const msg = `Web Push server keys not configured (${pushCfg.missingEnv.join(", ")}). Foreground browser Notifications API still works when permission is granted.`;
    await repo.addNotificationLog(profile.userId, {
      channel: "browser",
      eventType: params.eventType || "push_reminder",
      status: "unconfigured",
      recipient: "browser",
      messagePreview: params.title,
      errorMessage: msg,
    });
    return { ok: false, status: "unconfigured", message: msg };
  }

  const subs = await repo.listPushSubscriptions(profile.userId);
  if (subs.length === 0) {
    const msg = "No browser push subscriptions registered yet for this account.";
    await repo.addNotificationLog(profile.userId, {
      channel: "browser",
      eventType: params.eventType || "push_reminder",
      status: "failed",
      recipient: "browser",
      messagePreview: params.title,
      errorMessage: msg,
    });
    return { ok: false, status: "failed", message: msg };
  }

  webpush.setVapidDetails(pushCfg.subject, pushCfg.publicKey, pushCfg.privateKey);
  let sentCount = 0;
  let lastError = "";

  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        JSON.stringify({
          title: params.title,
          body: params.body,
          url: params.url || "/today",
        })
      );
      sentCount++;
    } catch (err) {
      lastError = err instanceof Error ? err.message : "Push delivery error";
    }
  }

  const status = sentCount > 0 ? "sent" : "failed";
  await repo.addNotificationLog(profile.userId, {
    channel: "browser",
    eventType: params.eventType || "push_reminder",
    status,
    recipient: `${subs.length} subscription(s)`,
    messagePreview: params.title,
    errorMessage: sentCount > 0 ? "" : lastError,
  });

  return {
    ok: sentCount > 0,
    status,
    message:
      sentCount > 0
        ? `Delivered Web Push notification to ${sentCount} device(s).`
        : `Web Push failed: ${lastError}`,
  };
}

export async function generateTtsVoiceMessage(
  repo: NivaRepository,
  profile: UserProfile,
  prefs: NotificationPreferences,
  params: { text: string; voiceId?: string; eventType?: string; ignoreQuietHours?: boolean }
): Promise<{
  ok: boolean;
  status: DispatchResult["status"];
  message: string;
  audioBase64?: string;
  mimeType?: string;
}> {
  const guard = await checkNotificationGuardrails(repo, profile, prefs, "voice_messages", {
    ignoreQuietHours: params.ignoreQuietHours,
  });
  if (guard) {
    await repo.addNotificationLog(profile.userId, {
      channel: "voice_messages",
      eventType: params.eventType || "voice_reminder",
      status: guard.status,
      recipient: "audio",
      messagePreview: params.text.slice(0, 120),
      errorMessage: guard.message,
    });
    return guard;
  }

  const ttsCfg = resolveTtsConfig();
  if (!ttsCfg.configured) {
    const msg = `TTS provider (${ttsCfg.provider}) is disconnected. Missing env: ${ttsCfg.missingEnv.join(", ")}`;
    await repo.addNotificationLog(profile.userId, {
      channel: "voice_messages",
      eventType: params.eventType || "voice_reminder",
      status: "unconfigured",
      recipient: "audio",
      messagePreview: params.text.slice(0, 120),
      errorMessage: msg,
    });
    return { ok: false, status: "unconfigured", message: msg };
  }

  try {
    const voice = params.voiceId || prefs.voiceId || "nova";
    let audioBuffer: ArrayBuffer;
    const mimeType = "audio/mpeg";

    if (ttsCfg.provider === "elevenlabs") {
      const voiceId = process.env.ELEVENLABS_VOICE_ID || voice;
      const res = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "xi-api-key": ttsCfg.elevenKey,
          },
          body: JSON.stringify({
            text: params.text,
            model_id: "eleven_multilingual_v2",
          }),
        }
      );
      if (!res.ok) {
        const err = await res.text();
        throw new Error(`ElevenLabs error (${res.status}): ${err.slice(0, 180)}`);
      }
      audioBuffer = await res.arrayBuffer();
    } else {
      const res = await fetch("https://api.openai.com/v1/audio/speech", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ttsCfg.openaiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini-tts",
          voice,
          input: params.text,
        }),
      });
      if (!res.ok) {
        const err = await res.text();
        throw new Error(`OpenAI TTS error (${res.status}): ${err.slice(0, 180)}`);
      }
      audioBuffer = await res.arrayBuffer();
    }

    await repo.addNotificationLog(profile.userId, {
      channel: "voice_messages",
      eventType: params.eventType || "voice_reminder",
      status: "sent",
      recipient: voice,
      messagePreview: params.text.slice(0, 120),
      errorMessage: "",
    });

    return {
      ok: true,
      status: "sent",
      message: "Voice message generated.",
      audioBase64: Buffer.from(audioBuffer).toString("base64"),
      mimeType,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Voice generation failed";
    await repo.addNotificationLog(profile.userId, {
      channel: "voice_messages",
      eventType: params.eventType || "voice_reminder",
      status: "failed",
      recipient: prefs.voiceId,
      messagePreview: params.text.slice(0, 120),
      errorMessage: msg,
    });
    return { ok: false, status: "failed", message: msg };
  }
}

export function buildAutomatedCallTwiml(script: string, displayName: string): string {
  const safeXml = (s: string) =>
    s
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&apos;");

  const disclosure = `Hello ${displayName}. This is an automated reminder call from NIVA, your personal companion.`;
  const optOut =
    "To opt-out, you can pause or disable automated calls anytime in your NIVA Notification Control Centre.";
  const fullText = `${disclosure} ${script} ${optOut}`;

  return `<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="alice">${safeXml(fullText)}</Say></Response>`;
}

export async function placeAutomatedCall(
  repo: NivaRepository,
  profile: UserProfile,
  prefs: NotificationPreferences,
  params: { script: string; eventType?: string; ignoreQuietHours?: boolean }
): Promise<DispatchResult> {
  const guard = await checkNotificationGuardrails(repo, profile, prefs, "automated_calls", {
    ignoreQuietHours: params.ignoreQuietHours,
  });
  if (guard) {
    await repo.addNotificationLog(profile.userId, {
      channel: "automated_calls",
      eventType: params.eventType || "automated_call",
      status: guard.status,
      recipient: prefs.phoneNumber || "unset",
      messagePreview: params.script.slice(0, 120),
      errorMessage: guard.message,
    });
    return guard;
  }

  if (!prefs.phoneNumber) {
    const msg = "No destination phone number saved in Notification Control Centre.";
    await repo.addNotificationLog(profile.userId, {
      channel: "automated_calls",
      eventType: params.eventType || "automated_call",
      status: "failed",
      recipient: "unset",
      messagePreview: params.script.slice(0, 120),
      errorMessage: msg,
    });
    return { ok: false, status: "failed", message: msg };
  }

  const telCfg = resolveTelephonyConfig();
  if (!telCfg.configured) {
    const msg = `Telephony provider (${telCfg.provider}) is disconnected. Missing env: ${telCfg.missingEnv.join(", ")}. Calls are never simulated.`;
    await repo.addNotificationLog(profile.userId, {
      channel: "automated_calls",
      eventType: params.eventType || "automated_call",
      status: "unconfigured",
      recipient: prefs.phoneNumber,
      messagePreview: params.script.slice(0, 120),
      errorMessage: msg,
    });
    return { ok: false, status: "unconfigured", message: msg, provider: telCfg.provider };
  }

  try {
    const twiml = buildAutomatedCallTwiml(params.script, profile.displayName);
    const body = new URLSearchParams({
      To: prefs.phoneNumber,
      From: telCfg.fromNumber,
      Twiml: twiml,
    });
    const authHeader = Buffer.from(`${telCfg.accountSid}:${telCfg.authToken}`).toString("base64");
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(telCfg.accountSid)}/Calls.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${authHeader}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: body.toString(),
      }
    );
    if (!res.ok) {
      const errTxt = await res.text();
      throw new Error(`Twilio API error (${res.status}): ${errTxt.slice(0, 200)}`);
    }

    await repo.addNotificationLog(profile.userId, {
      channel: "automated_calls",
      eventType: params.eventType || "automated_call",
      status: "sent",
      recipient: prefs.phoneNumber,
      messagePreview: params.script.slice(0, 120),
      errorMessage: "",
    });
    return {
      ok: true,
      status: "sent",
      message: `Automated call initiated to ${prefs.phoneNumber} via Twilio.`,
      provider: "twilio",
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Automated call failed";
    await repo.addNotificationLog(profile.userId, {
      channel: "automated_calls",
      eventType: params.eventType || "automated_call",
      status: "failed",
      recipient: prefs.phoneNumber,
      messagePreview: params.script.slice(0, 120),
      errorMessage: msg,
    });
    return { ok: false, status: "failed", message: msg, provider: "twilio" };
  }
}
