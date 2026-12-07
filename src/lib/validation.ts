import { z } from "zod";

export const timeStringSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be in HH:MM 24-hour format");

export const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format");

export const signUpSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password is too long"),
  displayName: z.string().trim().min(1, "Please enter a name").max(80).optional(),
});

export const signInSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export const profileUpdateSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  timezone: z.string().trim().min(1).max(80).optional(),
  wakeTime: timeStringSchema.optional(),
  sleepTime: timeStringSchema.optional(),
  dailyRoutine: z.string().max(2000).optional(),
  customCategories: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  aiEnabled: z.boolean().optional(),
  shareJournalWithAi: z.boolean().optional(),
  onboardingCompleted: z.boolean().optional(),
  onboardingSkippedSections: z.array(z.string().max(60)).max(20).optional(),
});

export const notificationPrefsUpdateSchema = z.object({
  inAppEnabled: z.boolean().optional(),
  browserEnabled: z.boolean().optional(),
  emailRemindersEnabled: z.boolean().optional(),
  aiEmailsEnabled: z.boolean().optional(),
  voiceMessagesEnabled: z.boolean().optional(),
  automatedCallsEnabled: z.boolean().optional(),
  morningCheckinEnabled: z.boolean().optional(),
  eveningCheckinEnabled: z.boolean().optional(),
  weeklySummaryEnabled: z.boolean().optional(),
  pauseAllReminders: z.boolean().optional(),
  frequency: z.enum(["minimal", "gentle", "structured"]).optional(),
  quietHoursStart: timeStringSchema.optional(),
  quietHoursEnd: timeStringSchema.optional(),
  voiceId: z.string().trim().min(1).max(60).optional(),
  phoneNumber: z
    .string()
    .trim()
    .max(30)
    .refine((val) => val === "" || /^\+[1-9]\d{6,14}$/.test(val), {
      message: "Phone number must be in E.164 format (e.g. +14155551234)",
    })
    .optional(),
  dailyCallLimit: z.number().int().min(0).max(5).optional(),
  weeklyCallLimit: z.number().int().min(0).max(14).optional(),
  consentRecord: z
    .object({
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
        "ai_journal_access",
      ]),
      granted: z.boolean(),
      explanationShown: z.string().min(1).max(500),
    })
    .optional(),
});

export const habitCreateSchema = z.object({
  name: z.string().trim().min(1, "Habit name is required").max(120),
  description: z.string().max(500).optional().default(""),
  category: z.string().trim().min(1).max(40).optional().default("Morning Care"),
  scheduledTime: timeStringSchema.optional().default("09:00"),
  estimatedDurationMin: z.number().int().min(1).max(480).optional().default(15),
  priority: z.enum(["gentle", "medium", "important"]).optional().default("medium"),
  recurrence: z.enum(["daily", "weekdays", "weekends", "custom"]).optional().default("daily"),
  customDays: z.array(z.number().int().min(0).max(6)).max(7).optional().default([]),
  notes: z.string().max(1000).optional().default(""),
  reminderEnabled: z.boolean().optional().default(false),
  reminderMinutesBefore: z.number().int().min(0).max(120).optional().default(10),
});

export const habitUpdateSchema = habitCreateSchema.partial().extend({
  sortOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

export const habitLogUpsertSchema = z.object({
  habitId: z.string().min(1),
  logDate: dateStringSchema,
  status: z.enum(["completed", "pending", "skipped", "rescheduled"]),
  rescheduledTo: z.string().max(40).nullable().optional(),
  notes: z.string().max(1000).optional().default(""),
});

export const scheduleBlockCreateSchema = z.object({
  title: z.string().trim().min(1, "Activity title is required").max(140),
  description: z.string().max(600).optional().default(""),
  blockDate: dateStringSchema,
  startTime: timeStringSchema,
  durationMin: z.number().int().min(1).max(480).optional().default(25),
  blockType: z.enum(["task", "habit", "break", "routine"]).optional().default("task"),
  habitId: z.string().nullable().optional().default(null),
  recurrence: z.enum(["once", "daily", "weekdays", "weekends", "custom"]).optional().default("once"),
  weekdayMask: z.array(z.number().int().min(0).max(6)).max(7).optional().default([]),
  status: z.enum(["pending", "in_progress", "completed", "skipped", "rescheduled"]).optional().default("pending"),
});

export const scheduleBlockUpdateSchema = scheduleBlockCreateSchema.partial().extend({
  sortOrder: z.number().int().min(0).optional(),
});

export const journalUpsertSchema = z.object({
  entryDate: dateStringSchema,
  howWasToday: z.string().max(2000).optional().default(""),
  wentWell: z.string().max(2000).optional().default(""),
  distractedMe: z.string().max(2000).optional().default(""),
  startingDifficult: z.string().max(2000).optional().default(""),
  tomorrowEasier: z.string().max(2000).optional().default(""),
  freeText: z.string().max(5000).optional().default(""),
});

export const aiChatRequestSchema = z.object({
  message: z.string().trim().min(1, "Please enter a message").max(3000),
  mode: z
    .enum([
      "chat",
      "morning_checkin",
      "task_initiation",
      "missed_task",
      "evening_reflection",
      "plan_tomorrow",
    ])
    .optional()
    .default("chat"),
  targetTaskTitle: z.string().max(200).optional(),
  localDate: dateStringSchema.optional(),
});

export const onboardingSubmitSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  timezone: z.string().trim().min(1).max(80).optional(),
  wakeTime: timeStringSchema.optional(),
  sleepTime: timeStringSchema.optional(),
  dailyRoutine: z.string().max(2000).optional(),
  starterHabits: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        category: z.string().trim().min(1).max(40).optional(),
        scheduledTime: timeStringSchema.optional(),
        estimatedDurationMin: z.number().int().min(1).max(480).optional(),
        priority: z.enum(["gentle", "medium", "important"]).optional(),
        recurrence: z.enum(["daily", "weekdays", "weekends", "custom"]).optional(),
      })
    )
    .max(15)
    .optional(),
  frequency: z.enum(["minimal", "gentle", "structured"]).optional(),
  channels: z
    .object({
      inAppEnabled: z.boolean().optional(),
      browserEnabled: z.boolean().optional(),
      emailRemindersEnabled: z.boolean().optional(),
      aiEmailsEnabled: z.boolean().optional(),
      voiceMessagesEnabled: z.boolean().optional(),
      automatedCallsEnabled: z.boolean().optional(),
      morningCheckinEnabled: z.boolean().optional(),
      eveningCheckinEnabled: z.boolean().optional(),
      weeklySummaryEnabled: z.boolean().optional(),
    })
    .optional(),
  skippedSections: z.array(z.string().max(60)).optional(),
});
