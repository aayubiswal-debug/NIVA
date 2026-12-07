import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleRouteError } from "@/lib/api-helpers";
import { formatLocalDate } from "@/lib/date-utils";
import { getRepository, requireAuthUser } from "@/lib/db";
import { generatePlainTextForChannel } from "@/lib/integrations/llm";
import {
  generateTtsVoiceMessage,
  placeAutomatedCall,
  sendEmailNotification,
  sendWebPushNotification,
} from "@/lib/integrations/notifications";

const testNotificationSchema = z.object({
  channel: z.enum([
    "in_app",
    "browser",
    "email_reminders",
    "ai_emails",
    "voice_messages",
    "automated_calls",
    "morning_checkin",
    "evening_checkin",
    "weekly_summary",
  ]),
  customMessage: z.string().max(400).optional(),
  ignoreQuietHours: z.boolean().optional().default(true),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuthUser();
    const body = await req.json();
    const parsed = testNotificationSchema.parse(body);
    const repo = getRepository();

    const [profile, prefs, habits, scheduleBlocks, logs] = await Promise.all([
      repo.ensureProfile(user.userId, user.email),
      repo.getNotificationPreferences(user.userId),
      repo.listHabits(user.userId),
      repo.listScheduleBlocks(user.userId),
      repo.listHabitLogs(user.userId),
    ]);

    const today = formatLocalDate(new Date(), profile.timezone);

    if (parsed.channel === "in_app") {
      if (prefs.pauseAllReminders) {
        return NextResponse.json({
          ok: false,
          status: "skipped_paused",
          message: "All reminders are currently paused.",
        });
      }
      if (!prefs.inAppEnabled) {
        return NextResponse.json({
          ok: false,
          status: "opted_out",
          message: "In-app reminders are turned off. Enable them first to test.",
        });
      }
      await repo.addNotificationLog(user.userId, {
        channel: "in_app",
        eventType: "test_in_app",
        status: "sent",
        recipient: "in-app",
        messagePreview: "Gentle test reminder from NIVA",
        errorMessage: "",
      });
      return NextResponse.json({
        ok: true,
        status: "sent",
        message: "In-app gentle reminder triggered.",
      });
    }

    if (parsed.channel === "browser") {
      const result = await sendWebPushNotification(repo, profile, prefs, {
        title: "NIVA gentle reminder",
        body: parsed.customMessage || `Hi ${profile.displayName}, one little step whenever you're ready.`,
        eventType: "test_browser_push",
        ignoreQuietHours: parsed.ignoreQuietHours,
      });
      return NextResponse.json(result);
    }

    if (parsed.channel === "email_reminders") {
      const result = await sendEmailNotification(repo, profile, prefs, {
        channel: "email_reminders",
        eventType: "test_email_reminder",
        subject: "NIVA: A gentle reminder for your day",
        textBody:
          parsed.customMessage ||
          `Hi ${profile.displayName},\n\nThis is a gentle test reminder from NIVA ("Your little companion for everyday progress").\nYou can pause or adjust reminders anytime in Notification Control Centre.`,
        ignoreQuietHours: parsed.ignoreQuietHours,
      });
      return NextResponse.json(result);
    }

    if (
      parsed.channel === "ai_emails" ||
      parsed.channel === "morning_checkin" ||
      parsed.channel === "evening_checkin" ||
      parsed.channel === "weekly_summary"
    ) {
      const promptMap: Record<string, string> = {
        ai_emails: "Write a brief, warm 3-sentence personalised email check-in for today.",
        morning_checkin:
          "Write a calm morning check-in mentioning up to 3 scheduled items and one tiny first step.",
        evening_checkin:
          "Write a gentle, guilt-free evening reflection message asking what went well today.",
        weekly_summary:
          "Write a warm weekly progress summary focusing on steady routines rather than streaks.",
      };

      const aiText = await generatePlainTextForChannel(promptMap[parsed.channel], {
        profile,
        prefs,
        habits,
        recentLogs: logs,
        scheduleBlocks,
        recentMessages: [],
        journalEntries: [],
        localDate: today,
        mode: parsed.channel,
      });

      if (!aiText.ok || !aiText.text) {
        await repo.addNotificationLog(user.userId, {
          channel: parsed.channel,
          eventType: `test_${parsed.channel}`,
          status: "unconfigured",
          recipient: profile.email,
          messagePreview: parsed.channel,
          errorMessage: aiText.error || "LLM unconfigured",
        });
        return NextResponse.json({
          ok: false,
          status: "unconfigured",
          message: aiText.error || "LLM provider is disconnected.",
        });
      }

      if (parsed.channel === "ai_emails" || parsed.channel === "weekly_summary") {
        const emailResult = await sendEmailNotification(repo, profile, prefs, {
          channel: parsed.channel,
          eventType: `test_${parsed.channel}`,
          subject:
            parsed.channel === "weekly_summary"
              ? "NIVA: Your gentle weekly summary"
              : `NIVA: A quick note for ${profile.displayName}`,
          textBody: aiText.text,
          ignoreQuietHours: parsed.ignoreQuietHours,
        });
        return NextResponse.json({ ...emailResult, generatedPreview: aiText.text });
      }

      await repo.addNotificationLog(user.userId, {
        channel: parsed.channel,
        eventType: `test_${parsed.channel}`,
        status: "sent",
        recipient: "in-app",
        messagePreview: aiText.text.slice(0, 120),
        errorMessage: "",
      });
      return NextResponse.json({
        ok: true,
        status: "sent",
        message: "AI check-in generated successfully.",
        generatedPreview: aiText.text,
      });
    }

    if (parsed.channel === "voice_messages") {
      const tts = await generateTtsVoiceMessage(repo, profile, prefs, {
        text:
          parsed.customMessage ||
          `Hi ${profile.displayName}, this is NIVA. Let's take one small, calm step together.`,
        eventType: "test_voice_message",
        ignoreQuietHours: parsed.ignoreQuietHours,
      });
      return NextResponse.json(tts);
    }

    if (parsed.channel === "automated_calls") {
      const callResult = await placeAutomatedCall(repo, profile, prefs, {
        script:
          parsed.customMessage ||
          "Your scheduled focus anchor is starting soon. Remember, even five gentle minutes counts.",
        eventType: "test_automated_call",
        ignoreQuietHours: parsed.ignoreQuietHours,
      });
      return NextResponse.json(callResult);
    }

    return NextResponse.json({ ok: false, status: "failed", message: "Unknown channel" }, { status: 400 });
  } catch (err) {
    return handleRouteError(err);
  }
}
