import type {
  AiMessage,
  ConsentLog,
  Habit,
  HabitLog,
  JournalEntry,
  NivaExportBundle,
  NotificationLog,
  NotificationPreferences,
  PushSubscriptionRecord,
  ScheduleBlock,
  UserProfile,
} from "@/lib/types";

export interface AuthUser {
  userId: string;
  email: string;
}

export interface NivaRepository {
  // Profile
  getProfile(userId: string): Promise<UserProfile | null>;
  ensureProfile(userId: string, email: string, displayName?: string): Promise<UserProfile>;
  updateProfile(userId: string, patch: Partial<UserProfile>): Promise<UserProfile>;

  // Notification Preferences & Consent
  getNotificationPreferences(userId: string): Promise<NotificationPreferences>;
  updateNotificationPreferences(
    userId: string,
    patch: Partial<NotificationPreferences>
  ): Promise<NotificationPreferences>;
  addConsentLog(
    userId: string,
    entry: Omit<ConsentLog, "id" | "userId" | "createdAt">
  ): Promise<ConsentLog>;
  getConsentLogs(userId: string): Promise<ConsentLog[]>;

  // Habits & Logs
  listHabits(userId: string): Promise<Habit[]>;
  createHabit(
    userId: string,
    input: Omit<Habit, "id" | "userId" | "sortOrder" | "isActive" | "createdAt" | "updatedAt">
  ): Promise<Habit>;
  updateHabit(userId: string, habitId: string, patch: Partial<Habit>): Promise<Habit | null>;
  deleteHabit(userId: string, habitId: string): Promise<boolean>;
  reorderHabits(userId: string, orderedIds: string[]): Promise<void>;

  listHabitLogs(userId: string, startDate?: string, endDate?: string): Promise<HabitLog[]>;
  upsertHabitLog(
    userId: string,
    input: {
      habitId: string;
      logDate: string;
      status: HabitLog["status"];
      rescheduledTo?: string | null;
      notes?: string;
    }
  ): Promise<HabitLog>;

  // Schedule Blocks
  listScheduleBlocks(userId: string, startDate?: string, endDate?: string): Promise<ScheduleBlock[]>;
  createScheduleBlock(
    userId: string,
    input: Omit<ScheduleBlock, "id" | "userId" | "sortOrder" | "createdAt" | "updatedAt">
  ): Promise<ScheduleBlock>;
  updateScheduleBlock(
    userId: string,
    blockId: string,
    patch: Partial<ScheduleBlock>
  ): Promise<ScheduleBlock | null>;
  deleteScheduleBlock(userId: string, blockId: string): Promise<boolean>;
  reorderScheduleBlocks(userId: string, orderedIds: string[]): Promise<void>;

  // AI Messages
  listAiMessages(userId: string, limit?: number): Promise<AiMessage[]>;
  addAiMessage(
    userId: string,
    input: Omit<AiMessage, "id" | "userId" | "createdAt">
  ): Promise<AiMessage>;
  clearAiMessages(userId: string): Promise<void>;

  // Journal Entries
  listJournalEntries(userId: string): Promise<JournalEntry[]>;
  getJournalEntryByDate(userId: string, entryDate: string): Promise<JournalEntry | null>;
  upsertJournalEntry(
    userId: string,
    input: Omit<JournalEntry, "id" | "userId" | "createdAt" | "updatedAt">
  ): Promise<JournalEntry>;

  // Push Subscriptions & Notification Logs
  listPushSubscriptions(userId: string): Promise<PushSubscriptionRecord[]>;
  upsertPushSubscription(
    userId: string,
    input: Omit<PushSubscriptionRecord, "id" | "userId" | "createdAt">
  ): Promise<PushSubscriptionRecord>;
  deletePushSubscription(userId: string, endpoint: string): Promise<void>;

  listNotificationLogs(userId: string, limit?: number): Promise<NotificationLog[]>;
  addNotificationLog(
    userId: string,
    input: Omit<NotificationLog, "id" | "userId" | "createdAt">
  ): Promise<NotificationLog>;
  countSentCallsSince(userId: string, isoTimestamp: string): Promise<number>;

  // Data Export & Account Deletion
  exportUserBundle(userId: string): Promise<NivaExportBundle>;
  deleteAccount(userId: string): Promise<void>;
}
