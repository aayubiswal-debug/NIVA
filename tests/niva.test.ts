import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createSessionToken,
  hashPassword,
  verifyPassword,
  verifySessionToken,
} from "@/lib/auth/session";
import {
  getTimeAwarenessState,
  isHabitScheduledOnDate,
  isWithinQuietHours,
} from "@/lib/date-utils";
import {
  LocalSqliteRepository,
  resetSqliteInstanceForTests,
} from "@/lib/db/sqlite";
import {
  buildUserContextSnapshot,
  generateNivaAiResponse,
} from "@/lib/integrations/llm";
import {
  buildAutomatedCallTwiml,
  checkNotificationGuardrails,
  generateTtsVoiceMessage,
  placeAutomatedCall,
  sendEmailNotification,
  sendWebPushNotification,
} from "@/lib/integrations/notifications";
import { getIntegrationStatus } from "@/lib/integrations/status";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "niva-test-"));
const dbPath = path.join(tempDir, "test-niva.db");

describe("PROJECT NIVA Core Backend & Integrations", () => {
  beforeEach(() => {
    if (fs.existsSync(dbPath)) {
      resetSqliteInstanceForTests(dbPath);
      fs.rmSync(dbPath, { force: true });
    }
    resetSqliteInstanceForTests(dbPath);
    delete process.env.LLM_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.RESEND_API_KEY;
    delete process.env.EMAIL_FROM;
    delete process.env.TWILIO_ACCOUNT_SID;
    delete process.env.TWILIO_AUTH_TOKEN;
    delete process.env.TWILIO_FROM_NUMBER;
    delete process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
  });

  afterAll(() => {
    resetSqliteInstanceForTests();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("hashes passwords and verifies signed session tokens securely", () => {
    const hash = hashPassword("calm-morning-123");
    expect(verifyPassword("calm-morning-123", hash)).toBe(true);
    expect(verifyPassword("wrong-pass", hash)).toBe(false);

    const token = createSessionToken("user-1", "maya@example.com");
    const payload = verifySessionToken(token);
    expect(payload?.sub).toBe("user-1");
    expect(payload?.email).toBe("maya@example.com");

    // Tampered signature must fail
    const tampered = `${token.slice(0, -3)}xxx`;
    expect(verifySessionToken(tampered)).toBeNull();
  });

  it("creates user with all external notification channels defaulting to OFF", async () => {
    const repo = new LocalSqliteRepository();
    const user = await repo.createUser("maya@example.com", "password123", "Maya");
    const prefs = await repo.getNotificationPreferences(user.userId);

    expect(prefs.inAppEnabled).toBe(false);
    expect(prefs.browserEnabled).toBe(false);
    expect(prefs.emailRemindersEnabled).toBe(false);
    expect(prefs.aiEmailsEnabled).toBe(false);
    expect(prefs.voiceMessagesEnabled).toBe(false);
    expect(prefs.automatedCallsEnabled).toBe(false);
    expect(prefs.morningCheckinEnabled).toBe(false);
    expect(prefs.eveningCheckinEnabled).toBe(false);
    expect(prefs.weeklySummaryEnabled).toBe(false);
    expect(prefs.pauseAllReminders).toBe(false);
  });

  it("persists habits, logs, schedule blocks, calendar history edits, and data export", async () => {
    const repo = new LocalSqliteRepository();
    const user = await repo.createUser("alex@example.com", "password123", "Alex");

    const h1 = await repo.createHabit(user.userId, {
      name: "Drink water",
      description: "One glass",
      category: "Morning Care",
      scheduledTime: "08:30",
      estimatedDurationMin: 3,
      priority: "gentle",
      recurrence: "daily",
      customDays: [],
      notes: "",
      reminderEnabled: true,
      reminderMinutesBefore: 10,
    });
    const h2 = await repo.createHabit(user.userId, {
      name: "Study 15 mins",
      description: "",
      category: "Focus & Study",
      scheduledTime: "10:00",
      estimatedDurationMin: 15,
      priority: "important",
      recurrence: "weekdays",
      customDays: [],
      notes: "",
      reminderEnabled: false,
      reminderMinutesBefore: 10,
    });

    await repo.reorderHabits(user.userId, [h2.id, h1.id]);
    const ordered = await repo.listHabits(user.userId);
    expect(ordered.map((h) => h.id)).toEqual([h2.id, h1.id]);

    // Log status & calendar edit
    await repo.upsertHabitLog(user.userId, {
      habitId: h1.id,
      logDate: "2026-12-06",
      status: "completed",
    });
    await repo.upsertHabitLog(user.userId, {
      habitId: h1.id,
      logDate: "2026-12-06",
      status: "rescheduled",
      rescheduledTo: "11:00",
    });
    const logs = await repo.listHabitLogs(user.userId, "2026-12-06", "2026-12-06");
    expect(logs[0].status).toBe("rescheduled");
    expect(logs[0].rescheduledTo).toBe("11:00");

    // Schedule block
    const block = await repo.createScheduleBlock(user.userId, {
      title: "Gentle reset",
      description: "Clear desk",
      blockDate: "2026-12-07",
      startTime: "10:00",
      durationMin: 15,
      blockType: "task",
      habitId: null,
      recurrence: "once",
      weekdayMask: [],
      status: "pending",
    });
    expect(block.title).toBe("Gentle reset");

    // Export bundle
    const bundle = await repo.exportUserBundle(user.userId);
    expect(bundle.habits.length).toBe(2);
    expect(bundle.scheduleBlocks.length).toBe(1);
    expect(bundle.habitLogs.length).toBe(1);

    // Account deletion cascades cleanly
    await repo.deleteAccount(user.userId);
    expect(await repo.getProfile(user.userId)).toBeNull();
    expect(await repo.listHabits(user.userId)).toEqual([]);
  });

  it("evaluates time awareness and quiet hours accurately", () => {
    expect(
      getTimeAwarenessState("10:00", 30, "pending", "2026-12-07", "2026-12-07", "11:00")
    ).toBe("overdue");
    expect(
      getTimeAwarenessState("10:00", 30, "pending", "2026-12-07", "2026-12-07", "10:15")
    ).toBe("now");
    expect(
      getTimeAwarenessState("14:00", 30, "pending", "2026-12-07", "2026-12-07", "11:00")
    ).toBe("upcoming");
    expect(
      getTimeAwarenessState("10:00", 30, "completed", "2026-12-07", "2026-12-07", "11:00")
    ).toBe("done");

    // Overnight quiet hours 22:00 -> 08:00
    expect(isWithinQuietHours("23:30", "22:00", "08:00")).toBe(true);
    expect(isWithinQuietHours("07:15", "22:00", "08:00")).toBe(true);
    expect(isWithinQuietHours("14:00", "22:00", "08:00")).toBe(false);

    // Weekday recurrence check (2026-12-07 is Monday)
    expect(
      isHabitScheduledOnDate(
        {
          id: "1",
          userId: "u",
          name: "Weekday study",
          description: "",
          category: "Focus",
          scheduledTime: "09:00",
          estimatedDurationMin: 15,
          priority: "medium",
          recurrence: "weekdays",
          customDays: [],
          notes: "",
          sortOrder: 0,
          reminderEnabled: false,
          reminderMinutesBefore: 10,
          isActive: true,
          createdAt: "",
          updatedAt: "",
        },
        "2026-12-07"
      )
    ).toBe(true);
  });

  it("enforces pause-all reminders, call limits, and never fakes unconfigured integrations", async () => {
    const repo = new LocalSqliteRepository();
    const user = await repo.createUser("sam@example.com", "password123", "Sam");
    const profile = await repo.ensureProfile(user.userId, user.email);

    // Pause all blocks dispatch without erasing data
    await repo.updateNotificationPreferences(user.userId, {
      emailRemindersEnabled: true,
      pauseAllReminders: true,
    });
    let prefs = await repo.getNotificationPreferences(user.userId);
    const pausedRes = await sendEmailNotification(repo, profile, prefs, {
      channel: "email_reminders",
      eventType: "test",
      subject: "Test",
      textBody: "Hi",
      ignoreQuietHours: true,
    });
    expect(pausedRes.ok).toBe(false);
    expect(pausedRes.status).toBe("skipped_paused");

    // Unpause -> still disconnected because RESEND_API_KEY is absent (never fakes sent!)
    await repo.updateNotificationPreferences(user.userId, {
      pauseAllReminders: false,
      voiceMessagesEnabled: true,
      automatedCallsEnabled: true,
      browserEnabled: true,
      phoneNumber: "+14155551234",
    });
    prefs = await repo.getNotificationPreferences(user.userId);

    const emailUnconf = await sendEmailNotification(repo, profile, prefs, {
      channel: "email_reminders",
      eventType: "test",
      subject: "Test",
      textBody: "Hi",
      ignoreQuietHours: true,
    });
    expect(emailUnconf.ok).toBe(false);
    expect(emailUnconf.status).toBe("unconfigured");

    const pushUnconf = await sendWebPushNotification(repo, profile, prefs, {
      title: "Test",
      body: "Hi",
      ignoreQuietHours: true,
    });
    expect(pushUnconf.ok).toBe(false);
    expect(pushUnconf.status).toBe("unconfigured");

    const ttsUnconf = await generateTtsVoiceMessage(repo, profile, prefs, {
      text: "Hello Sam",
      ignoreQuietHours: true,
    });
    expect(ttsUnconf.ok).toBe(false);
    expect(ttsUnconf.status).toBe("unconfigured");

    const callUnconf = await placeAutomatedCall(repo, profile, prefs, {
      script: "Gentle anchor reminder",
      ignoreQuietHours: true,
    });
    expect(callUnconf.ok).toBe(false);
    expect(callUnconf.status).toBe("unconfigured");

    // TwiML always discloses automated call + opt-out
    const twiml = buildAutomatedCallTwiml("Start your 5-minute stretch.", "Sam");
    expect(twiml).toContain("automated reminder call from NIVA");
    expect(twiml).toContain("opt-out".replace("-", "-"));
    expect(twiml).toContain("pause or disable automated calls");

    // Daily call limit enforcement
    await repo.addNotificationLog(user.userId, {
      channel: "automated_calls",
      eventType: "call",
      status: "sent",
      recipient: "+14155551234",
      messagePreview: "Reminder",
      errorMessage: "",
    });
    const limitGuard = await checkNotificationGuardrails(repo, profile, prefs, "automated_calls", {
      ignoreQuietHours: true,
    });
    expect(limitGuard?.status).toBe("skipped_limit");

    const status = getIntegrationStatus();
    expect(status.llm.configured).toBe(false);
    expect(status.email.configured).toBe(false);
    expect(status.telephony.configured).toBe(false);
  });

  it("protects journal privacy from AI unless opted in and parses structured LLM proposals", async () => {
    const repo = new LocalSqliteRepository();
    const user = await repo.createUser("lee@example.com", "password123", "Lee");
    const profile = await repo.ensureProfile(user.userId, user.email);
    const prefs = await repo.getNotificationPreferences(user.userId);
    const entry = await repo.upsertJournalEntry(user.userId, {
      entryDate: "2026-12-07",
      howWasToday: "Private anxious thoughts",
      wentWell: "Walked outside",
      distractedMe: "",
      startingDifficult: "",
      tomorrowEasier: "",
      freeText: "Secret journal text",
    });

    // Default: shareJournalWithAi is false
    const privateSnap = buildUserContextSnapshot({
      profile,
      prefs,
      habits: [],
      recentLogs: [],
      scheduleBlocks: [],
      recentMessages: [],
      journalEntries: [entry],
      localDate: "2026-12-07",
      mode: "chat",
    });
    expect(privateSnap.recentJournalOptIn).toBeUndefined();

    // Opt-in enabled
    const optedInSnap = buildUserContextSnapshot({
      profile: { ...profile, shareJournalWithAi: true },
      prefs,
      habits: [],
      recentLogs: [],
      scheduleBlocks: [],
      recentMessages: [],
      journalEntries: [entry],
      localDate: "2026-12-07",
      mode: "chat",
    });
    expect(optedInSnap.recentJournalOptIn).toBeDefined();

    // Disconnected LLM fails honestly
    const unconfAi = await generateNivaAiResponse("I can't get myself to study.", {
      profile,
      prefs,
      habits: [],
      recentLogs: [],
      scheduleBlocks: [],
      recentMessages: [],
      journalEntries: [],
      localDate: "2026-12-07",
      mode: "task_initiation",
    });
    expect(unconfAi.configured).toBe(false);

    // Configured LLM parses structured suggestions cleanly
    process.env.OPENAI_API_KEY = "test-key";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                reply: "Let's keep it gentle. Just open your notebook for 5 minutes.",
                microSteps: ["Put notebook on desk", "Open to first blank page"],
                proposals: [
                  {
                    kind: "create_schedule_block",
                    summary: "Add 5-minute notebook start at 15:00",
                    payload: { title: "5-min study start", startTime: "15:00", durationMin: 5 },
                  },
                ],
              }),
            },
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const aiRes = await generateNivaAiResponse("I can't get myself to study.", {
      profile,
      prefs,
      habits: [],
      recentLogs: [],
      scheduleBlocks: [],
      recentMessages: [],
      journalEntries: [],
      localDate: "2026-12-07",
      mode: "task_initiation",
    });
    expect(aiRes.configured).toBe(true);
    expect(aiRes.microSteps).toHaveLength(2);
    expect(aiRes.proposals?.[0]?.kind).toBe("create_schedule_block");

    vi.unstubAllGlobals();
  });
});
