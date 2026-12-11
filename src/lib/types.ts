export type HabitPriority = "gentle" | "medium" | "important";
export type HabitRecurrence = "daily" | "weekdays" | "weekends" | "custom";
export type HabitStatus = "completed" | "pending" | "skipped" | "rescheduled";

export type ScheduleBlockType = "task" | "habit" | "break" | "routine";
export type ScheduleRecurrence = "once" | "daily" | "weekdays" | "weekends" | "custom";
export type ScheduleStatus = "pending" | "in_progress" | "completed" | "skipped" | "rescheduled";

export type NotificationFrequency = "minimal" | "gentle" | "structured";

export type NotificationChannel =
  | "in_app"
  | "browser"
  | "email_reminders"
  | "ai_emails"
  | "voice_messages"
  | "automated_calls"
  | "morning_checkin"
  | "evening_checkin"
  | "weekly_summary";

export interface UserProfile {
  userId: string;
  email: string;
  displayName: string;
  timezone: string;
  wakeTime: string;
  sleepTime: string;
  dailyRoutine: string;
  customCategories: string[];
  aiEnabled: boolean;
  shareJournalWithAi: boolean;
  onboardingCompleted: boolean;
  onboardingSkippedSections: string[];
  createdAt: string;
  updatedAt: string;
}

export interface NotificationPreferences {
  userId: string;
  inAppEnabled: boolean;
  browserEnabled: boolean;
  emailRemindersEnabled: boolean;
  aiEmailsEnabled: boolean;
  voiceMessagesEnabled: boolean;
  automatedCallsEnabled: boolean;
  morningCheckinEnabled: boolean;
  eveningCheckinEnabled: boolean;
  weeklySummaryEnabled: boolean;
  pauseAllReminders: boolean;
  frequency: NotificationFrequency;
  quietHoursStart: string;
  quietHoursEnd: string;
  voiceId: string;
  phoneNumber: string;
  dailyCallLimit: number;
  weeklyCallLimit: number;
  updatedAt: string;
}

export interface ConsentLog {
  id: string;
  userId: string;
  channel: NotificationChannel | "ai_journal_access";
  granted: boolean;
  explanationShown: string;
  createdAt: string;
}

export interface Habit {
  id: string;
  userId: string;
  name: string;
  description: string;
  category: string;
  scheduledTime: string;
  estimatedDurationMin: number;
  priority: HabitPriority;
  recurrence: HabitRecurrence;
  customDays: number[]; // 0 (Sun) - 6 (Sat)
  notes: string;
  sortOrder: number;
  reminderEnabled: boolean;
  reminderMinutesBefore: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HabitLog {
  id: string;
  userId: string;
  habitId: string;
  logDate: string; // YYYY-MM-DD
  status: HabitStatus;
  rescheduledTo: string | null;
  notes: string;
  completedAt: string | null;
  updatedAt: string;
}

export interface HabitWithLog extends Habit {
  todayStatus: HabitStatus;
  todayLog: HabitLog | null;
}

export interface ScheduleBlock {
  id: string;
  userId: string;
  title: string;
  description: string;
  blockDate: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  durationMin: number;
  blockType: ScheduleBlockType;
  habitId: string | null;
  recurrence: ScheduleRecurrence;
  weekdayMask: number[]; // 0-6
  status: ScheduleStatus;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface AiProposal {
  id: string;
  kind: "create_schedule_block" | "reschedule_block" | "create_habit" | "break_down_steps";
  summary: string;
  payload: Record<string, unknown>;
  applied?: boolean;
}

export interface AiMessage {
  id: string;
  userId: string;
  role: "user" | "assistant" | "system";
  content: string;
  metadata: {
    mode?: string;
    microSteps?: string[];
    proposals?: AiProposal[];
    provider?: string;
    model?: string;
  };
  createdAt: string;
}

export interface JournalEntry {
  id: string;
  userId: string;
  entryDate: string; // YYYY-MM-DD
  howWasToday: string;
  wentWell: string;
  distractedMe: string;
  startingDifficult: string;
  tomorrowEasier: string;
  freeText: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationLog {
  id: string;
  userId: string;
  channel: NotificationChannel;
  eventType: string;
  status:
    | "sent"
    | "failed"
    | "skipped_paused"
    | "skipped_quiet_hours"
    | "skipped_limit"
    | "unconfigured"
    | "opted_out";
  recipient: string;
  messagePreview: string;
  errorMessage: string;
  createdAt: string;
}

export interface PushSubscriptionRecord {
  id: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string;
  createdAt: string;
}

export interface IntegrationStatus {
  database: {
    mode: "supabase" | "postgres" | "local-sqlite";
    connected: boolean;
    label: string;
  };
  llm: {
    configured: boolean;
    provider: string;
    model: string;
    missingEnv: string[];
  };
  email: {
    configured: boolean;
    provider: string;
    missingEnv: string[];
  };
  webPush: {
    configured: boolean;
    publicKeyPresent: boolean;
    missingEnv: string[];
  };
  tts: {
    configured: boolean;
    provider: string;
    missingEnv: string[];
  };
  telephony: {
    configured: boolean;
    provider: string;
    missingEnv: string[];
    note: string;
  };
}

export interface NivaExportBundle {
  exportedAt: string;
  profile: UserProfile;
  notificationPreferences: NotificationPreferences;
  habits: Habit[];
  habitLogs: HabitLog[];
  scheduleBlocks: ScheduleBlock[];
  journalEntries: JournalEntry[];
  aiMessages: AiMessage[];
  consentLogs: ConsentLog[];
  notificationLogs: NotificationLog[];
}
