import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { DEFAULT_CATEGORIES } from "@/lib/constants";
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
import type { AuthUser, NivaRepository } from "./types";

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export async function createSupabaseServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const cookieStore = await cookies();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(
        cookiesToSet: Array<{
          name: string;
          value: string;
          options?: Record<string, unknown>;
        }>
      ) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Server component read-only context
        }
      },
    },
  });
}

export function createSupabaseAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function getSupabaseAuthUser(): Promise<AuthUser | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !user.email) return null;
  return { userId: user.id, email: user.email };
}

function mapProfile(r: Record<string, unknown>): UserProfile {
  return {
    userId: String(r.user_id),
    email: String(r.email),
    displayName: String(r.display_name),
    timezone: String(r.timezone),
    wakeTime: String(r.wake_time),
    sleepTime: String(r.sleep_time),
    dailyRoutine: String(r.daily_routine),
    customCategories: (r.custom_categories as string[]) ?? DEFAULT_CATEGORIES,
    aiEnabled: Boolean(r.ai_enabled),
    shareJournalWithAi: Boolean(r.share_journal_with_ai),
    onboardingCompleted: Boolean(r.onboarding_completed),
    onboardingSkippedSections: (r.onboarding_skipped_sections as string[]) ?? [],
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function mapPrefs(r: Record<string, unknown>): NotificationPreferences {
  return {
    userId: String(r.user_id),
    inAppEnabled: Boolean(r.in_app_enabled),
    browserEnabled: Boolean(r.browser_enabled),
    emailRemindersEnabled: Boolean(r.email_reminders_enabled),
    aiEmailsEnabled: Boolean(r.ai_emails_enabled),
    voiceMessagesEnabled: Boolean(r.voice_messages_enabled),
    automatedCallsEnabled: Boolean(r.automated_calls_enabled),
    morningCheckinEnabled: Boolean(r.morning_checkin_enabled),
    eveningCheckinEnabled: Boolean(r.evening_checkin_enabled),
    weeklySummaryEnabled: Boolean(r.weekly_summary_enabled),
    pauseAllReminders: Boolean(r.pause_all_reminders),
    frequency: r.frequency as NotificationPreferences["frequency"],
    quietHoursStart: String(r.quiet_hours_start),
    quietHoursEnd: String(r.quiet_hours_end),
    voiceId: String(r.voice_id),
    phoneNumber: String(r.phone_number ?? ""),
    dailyCallLimit: Number(r.daily_call_limit ?? 1),
    weeklyCallLimit: Number(r.weekly_call_limit ?? 3),
    updatedAt: String(r.updated_at),
  };
}

function mapHabit(r: Record<string, unknown>): Habit {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    name: String(r.name),
    description: String(r.description ?? ""),
    category: String(r.category),
    scheduledTime: String(r.scheduled_time),
    estimatedDurationMin: Number(r.estimated_duration_min),
    priority: r.priority as Habit["priority"],
    recurrence: r.recurrence as Habit["recurrence"],
    customDays: (r.custom_days as number[]) ?? [],
    notes: String(r.notes ?? ""),
    sortOrder: Number(r.sort_order ?? 0),
    reminderEnabled: Boolean(r.reminder_enabled),
    reminderMinutesBefore: Number(r.reminder_minutes_before ?? 10),
    isActive: Boolean(r.is_active),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function mapHabitLog(r: Record<string, unknown>): HabitLog {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    habitId: String(r.habit_id),
    logDate: String(r.log_date),
    status: r.status as HabitLog["status"],
    rescheduledTo: r.rescheduled_to ? String(r.rescheduled_to) : null,
    notes: String(r.notes ?? ""),
    completedAt: r.completed_at ? String(r.completed_at) : null,
    updatedAt: String(r.updated_at),
  };
}

function mapBlock(r: Record<string, unknown>): ScheduleBlock {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    title: String(r.title),
    description: String(r.description ?? ""),
    blockDate: String(r.block_date),
    startTime: String(r.start_time),
    durationMin: Number(r.duration_min),
    blockType: r.block_type as ScheduleBlock["blockType"],
    habitId: r.habit_id ? String(r.habit_id) : null,
    recurrence: r.recurrence as ScheduleBlock["recurrence"],
    weekdayMask: (r.weekday_mask as number[]) ?? [],
    status: r.status as ScheduleBlock["status"],
    sortOrder: Number(r.sort_order ?? 0),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export class SupabaseRepository implements NivaRepository {
  private async client() {
    return createSupabaseServerClient();
  }

  async getProfile(userId: string): Promise<UserProfile | null> {
    const supabase = await this.client();
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    return data ? mapProfile(data) : null;
  }

  async ensureProfile(userId: string, email: string, displayName?: string): Promise<UserProfile> {
    const existing = await this.getProfile(userId);
    if (existing) return existing;
    const supabase = await this.client();
    const { data, error } = await supabase
      .from("profiles")
      .insert({
        user_id: userId,
        email,
        display_name: displayName || email.split("@")[0] || "Friend",
        custom_categories: DEFAULT_CATEGORIES,
      })
      .select("*")
      .single();
    if (error) throw error;

    await supabase.from("notification_preferences").upsert({ user_id: userId });
    return mapProfile(data);
  }

  async updateProfile(userId: string, patch: Partial<UserProfile>): Promise<UserProfile> {
    const supabase = await this.client();
    const dbPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.displayName !== undefined) dbPatch.display_name = patch.displayName;
    if (patch.timezone !== undefined) dbPatch.timezone = patch.timezone;
    if (patch.wakeTime !== undefined) dbPatch.wake_time = patch.wakeTime;
    if (patch.sleepTime !== undefined) dbPatch.sleep_time = patch.sleepTime;
    if (patch.dailyRoutine !== undefined) dbPatch.daily_routine = patch.dailyRoutine;
    if (patch.customCategories !== undefined) dbPatch.custom_categories = patch.customCategories;
    if (patch.aiEnabled !== undefined) dbPatch.ai_enabled = patch.aiEnabled;
    if (patch.shareJournalWithAi !== undefined) dbPatch.share_journal_with_ai = patch.shareJournalWithAi;
    if (patch.onboardingCompleted !== undefined) dbPatch.onboarding_completed = patch.onboardingCompleted;
    if (patch.onboardingSkippedSections !== undefined) {
      dbPatch.onboarding_skipped_sections = patch.onboardingSkippedSections;
    }

    const { data, error } = await supabase
      .from("profiles")
      .update(dbPatch)
      .eq("user_id", userId)
      .select("*")
      .single();
    if (error) throw error;
    return mapProfile(data);
  }

  async getNotificationPreferences(userId: string): Promise<NotificationPreferences> {
    const supabase = await this.client();
    const { data, error } = await supabase
      .from("notification_preferences")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    if (data) return mapPrefs(data);
    const { data: created, error: insErr } = await supabase
      .from("notification_preferences")
      .insert({ user_id: userId })
      .select("*")
      .single();
    if (insErr) throw insErr;
    return mapPrefs(created);
  }

  async updateNotificationPreferences(
    userId: string,
    patch: Partial<NotificationPreferences>
  ): Promise<NotificationPreferences> {
    const supabase = await this.client();
    const dbPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.inAppEnabled !== undefined) dbPatch.in_app_enabled = patch.inAppEnabled;
    if (patch.browserEnabled !== undefined) dbPatch.browser_enabled = patch.browserEnabled;
    if (patch.emailRemindersEnabled !== undefined) dbPatch.email_reminders_enabled = patch.emailRemindersEnabled;
    if (patch.aiEmailsEnabled !== undefined) dbPatch.ai_emails_enabled = patch.aiEmailsEnabled;
    if (patch.voiceMessagesEnabled !== undefined) dbPatch.voice_messages_enabled = patch.voiceMessagesEnabled;
    if (patch.automatedCallsEnabled !== undefined) dbPatch.automated_calls_enabled = patch.automatedCallsEnabled;
    if (patch.morningCheckinEnabled !== undefined) dbPatch.morning_checkin_enabled = patch.morningCheckinEnabled;
    if (patch.eveningCheckinEnabled !== undefined) dbPatch.evening_checkin_enabled = patch.eveningCheckinEnabled;
    if (patch.weeklySummaryEnabled !== undefined) dbPatch.weekly_summary_enabled = patch.weeklySummaryEnabled;
    if (patch.pauseAllReminders !== undefined) dbPatch.pause_all_reminders = patch.pauseAllReminders;
    if (patch.frequency !== undefined) dbPatch.frequency = patch.frequency;
    if (patch.quietHoursStart !== undefined) dbPatch.quiet_hours_start = patch.quietHoursStart;
    if (patch.quietHoursEnd !== undefined) dbPatch.quiet_hours_end = patch.quietHoursEnd;
    if (patch.voiceId !== undefined) dbPatch.voice_id = patch.voiceId;
    if (patch.phoneNumber !== undefined) dbPatch.phone_number = patch.phoneNumber;
    if (patch.dailyCallLimit !== undefined) dbPatch.daily_call_limit = patch.dailyCallLimit;
    if (patch.weeklyCallLimit !== undefined) dbPatch.weekly_call_limit = patch.weeklyCallLimit;

    const { data, error } = await supabase
      .from("notification_preferences")
      .update(dbPatch)
      .eq("user_id", userId)
      .select("*")
      .single();
    if (error) throw error;
    return mapPrefs(data);
  }

  async addConsentLog(
    userId: string,
    entry: Omit<ConsentLog, "id" | "userId" | "createdAt">
  ): Promise<ConsentLog> {
    const supabase = await this.client();
    const { data, error } = await supabase
      .from("consent_logs")
      .insert({
        user_id: userId,
        channel: entry.channel,
        granted: entry.granted,
        explanation_shown: entry.explanationShown,
      })
      .select("*")
      .single();
    if (error) throw error;
    return {
      id: String(data.id),
      userId: String(data.user_id),
      channel: data.channel,
      granted: Boolean(data.granted),
      explanationShown: String(data.explanation_shown),
      createdAt: String(data.created_at),
    };
  }

  async getConsentLogs(userId: string): Promise<ConsentLog[]> {
    const supabase = await this.client();
    const { data, error } = await supabase
      .from("consent_logs")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    return (data ?? []).map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      channel: r.channel,
      granted: Boolean(r.granted),
      explanationShown: String(r.explanation_shown),
      createdAt: String(r.created_at),
    }));
  }

  async listHabits(userId: string): Promise<Habit[]> {
    const supabase = await this.client();
    const { data, error } = await supabase
      .from("habits")
      .select("*")
      .eq("user_id", userId)
      .order("sort_order", { ascending: true });
    if (error) throw error;
    return (data ?? []).map(mapHabit);
  }

  async createHabit(
    userId: string,
    input: Omit<Habit, "id" | "userId" | "sortOrder" | "isActive" | "createdAt" | "updatedAt">
  ): Promise<Habit> {
    const supabase = await this.client();
    const existing = await this.listHabits(userId);
    const { data, error } = await supabase
      .from("habits")
      .insert({
        user_id: userId,
        name: input.name,
        description: input.description,
        category: input.category,
        scheduled_time: input.scheduledTime,
        estimated_duration_min: input.estimatedDurationMin,
        priority: input.priority,
        recurrence: input.recurrence,
        custom_days: input.customDays,
        notes: input.notes,
        sort_order: existing.length,
        reminder_enabled: input.reminderEnabled,
        reminder_minutes_before: input.reminderMinutesBefore,
      })
      .select("*")
      .single();
    if (error) throw error;
    return mapHabit(data);
  }

  async updateHabit(userId: string, habitId: string, patch: Partial<Habit>): Promise<Habit | null> {
    const supabase = await this.client();
    const dbPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.name !== undefined) dbPatch.name = patch.name;
    if (patch.description !== undefined) dbPatch.description = patch.description;
    if (patch.category !== undefined) dbPatch.category = patch.category;
    if (patch.scheduledTime !== undefined) dbPatch.scheduled_time = patch.scheduledTime;
    if (patch.estimatedDurationMin !== undefined) dbPatch.estimated_duration_min = patch.estimatedDurationMin;
    if (patch.priority !== undefined) dbPatch.priority = patch.priority;
    if (patch.recurrence !== undefined) dbPatch.recurrence = patch.recurrence;
    if (patch.customDays !== undefined) dbPatch.custom_days = patch.customDays;
    if (patch.notes !== undefined) dbPatch.notes = patch.notes;
    if (patch.sortOrder !== undefined) dbPatch.sort_order = patch.sortOrder;
    if (patch.reminderEnabled !== undefined) dbPatch.reminder_enabled = patch.reminderEnabled;
    if (patch.reminderMinutesBefore !== undefined) dbPatch.reminder_minutes_before = patch.reminderMinutesBefore;
    if (patch.isActive !== undefined) dbPatch.is_active = patch.isActive;

    const { data, error } = await supabase
      .from("habits")
      .update(dbPatch)
      .eq("id", habitId)
      .eq("user_id", userId)
      .select("*")
      .maybeSingle();
    if (error) throw error;
    return data ? mapHabit(data) : null;
  }

  async deleteHabit(userId: string, habitId: string): Promise<boolean> {
    const supabase = await this.client();
    const { error } = await supabase
      .from("habits")
      .delete()
      .eq("id", habitId)
      .eq("user_id", userId);
    if (error) throw error;
    return true;
  }

  async reorderHabits(userId: string, orderedIds: string[]): Promise<void> {
    const supabase = await this.client();
    await Promise.all(
      orderedIds.map((id, idx) =>
        supabase
          .from("habits")
          .update({ sort_order: idx, updated_at: new Date().toISOString() })
          .eq("id", id)
          .eq("user_id", userId)
      )
    );
  }

  async listHabitLogs(userId: string, startDate?: string, endDate?: string): Promise<HabitLog[]> {
    const supabase = await this.client();
    let query = supabase.from("habit_logs").select("*").eq("user_id", userId);
    if (startDate) query = query.gte("log_date", startDate);
    if (endDate) query = query.lte("log_date", endDate);
    const { data, error } = await query.order("log_date", { ascending: false });
    if (error) throw error;
    return (data ?? []).map(mapHabitLog);
  }

  async upsertHabitLog(
    userId: string,
    input: {
      habitId: string;
      logDate: string;
      status: HabitLog["status"];
      rescheduledTo?: string | null;
      notes?: string;
    }
  ): Promise<HabitLog> {
    const supabase = await this.client();
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from("habit_logs")
      .upsert(
        {
          user_id: userId,
          habit_id: input.habitId,
          log_date: input.logDate,
          status: input.status,
          rescheduled_to: input.rescheduledTo ?? null,
          notes: input.notes ?? "",
          completed_at: input.status === "completed" ? now : null,
          updated_at: now,
        },
        { onConflict: "habit_id,log_date" }
      )
      .select("*")
      .single();
    if (error) throw error;
    return mapHabitLog(data);
  }

  async listScheduleBlocks(
    userId: string,
    startDate?: string,
    endDate?: string
  ): Promise<ScheduleBlock[]> {
    const supabase = await this.client();
    let query = supabase.from("schedule_blocks").select("*").eq("user_id", userId);
    if (startDate && endDate) {
      query = query.or(`and(block_date.gte.${startDate},block_date.lte.${endDate}),recurrence.neq.once`);
    }
    const { data, error } = await query.order("start_time", { ascending: true });
    if (error) throw error;
    return (data ?? []).map(mapBlock);
  }

  async createScheduleBlock(
    userId: string,
    input: Omit<ScheduleBlock, "id" | "userId" | "sortOrder" | "createdAt" | "updatedAt">
  ): Promise<ScheduleBlock> {
    const supabase = await this.client();
    const existing = await this.listScheduleBlocks(userId);
    const { data, error } = await supabase
      .from("schedule_blocks")
      .insert({
        user_id: userId,
        title: input.title,
        description: input.description,
        block_date: input.blockDate,
        start_time: input.startTime,
        duration_min: input.durationMin,
        block_type: input.blockType,
        habit_id: input.habitId,
        recurrence: input.recurrence,
        weekday_mask: input.weekdayMask,
        status: input.status,
        sort_order: existing.length,
      })
      .select("*")
      .single();
    if (error) throw error;
    return mapBlock(data);
  }

  async updateScheduleBlock(
    userId: string,
    blockId: string,
    patch: Partial<ScheduleBlock>
  ): Promise<ScheduleBlock | null> {
    const supabase = await this.client();
    const dbPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.title !== undefined) dbPatch.title = patch.title;
    if (patch.description !== undefined) dbPatch.description = patch.description;
    if (patch.blockDate !== undefined) dbPatch.block_date = patch.blockDate;
    if (patch.startTime !== undefined) dbPatch.start_time = patch.startTime;
    if (patch.durationMin !== undefined) dbPatch.duration_min = patch.durationMin;
    if (patch.blockType !== undefined) dbPatch.block_type = patch.blockType;
    if (patch.habitId !== undefined) dbPatch.habit_id = patch.habitId;
    if (patch.recurrence !== undefined) dbPatch.recurrence = patch.recurrence;
    if (patch.weekdayMask !== undefined) dbPatch.weekday_mask = patch.weekdayMask;
    if (patch.status !== undefined) dbPatch.status = patch.status;
    if (patch.sortOrder !== undefined) dbPatch.sort_order = patch.sortOrder;

    const { data, error } = await supabase
      .from("schedule_blocks")
      .update(dbPatch)
      .eq("id", blockId)
      .eq("user_id", userId)
      .select("*")
      .maybeSingle();
    if (error) throw error;
    return data ? mapBlock(data) : null;
  }

  async deleteScheduleBlock(userId: string, blockId: string): Promise<boolean> {
    const supabase = await this.client();
    const { error } = await supabase
      .from("schedule_blocks")
      .delete()
      .eq("id", blockId)
      .eq("user_id", userId);
    if (error) throw error;
    return true;
  }

  async reorderScheduleBlocks(userId: string, orderedIds: string[]): Promise<void> {
    const supabase = await this.client();
    await Promise.all(
      orderedIds.map((id, idx) =>
        supabase
          .from("schedule_blocks")
          .update({ sort_order: idx, updated_at: new Date().toISOString() })
          .eq("id", id)
          .eq("user_id", userId)
      )
    );
  }

  async listAiMessages(userId: string, limit = 50): Promise<AiMessage[]> {
    const supabase = await this.client();
    const { data, error } = await supabase
      .from("ai_messages")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []).reverse().map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      role: r.role,
      content: String(r.content),
      metadata: (r.metadata as AiMessage["metadata"]) ?? {},
      createdAt: String(r.created_at),
    }));
  }

  async addAiMessage(
    userId: string,
    input: Omit<AiMessage, "id" | "userId" | "createdAt">
  ): Promise<AiMessage> {
    const supabase = await this.client();
    const { data, error } = await supabase
      .from("ai_messages")
      .insert({
        user_id: userId,
        role: input.role,
        content: input.content,
        metadata: input.metadata ?? {},
      })
      .select("*")
      .single();
    if (error) throw error;
    return {
      id: String(data.id),
      userId: String(data.user_id),
      role: data.role,
      content: String(data.content),
      metadata: (data.metadata as AiMessage["metadata"]) ?? {},
      createdAt: String(data.created_at),
    };
  }

  async clearAiMessages(userId: string): Promise<void> {
    const supabase = await this.client();
    const { error } = await supabase.from("ai_messages").delete().eq("user_id", userId);
    if (error) throw error;
  }

  async listJournalEntries(userId: string): Promise<JournalEntry[]> {
    const supabase = await this.client();
    const { data, error } = await supabase
      .from("journal_entries")
      .select("*")
      .eq("user_id", userId)
      .order("entry_date", { ascending: false });
    if (error) throw error;
    return (data ?? []).map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      entryDate: String(r.entry_date),
      howWasToday: String(r.how_was_today ?? ""),
      wentWell: String(r.went_well ?? ""),
      distractedMe: String(r.distracted_me ?? ""),
      startingDifficult: String(r.starting_difficult ?? ""),
      tomorrowEasier: String(r.tomorrow_easier ?? ""),
      freeText: String(r.free_text ?? ""),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));
  }

  async getJournalEntryByDate(userId: string, entryDate: string): Promise<JournalEntry | null> {
    const supabase = await this.client();
    const { data, error } = await supabase
      .from("journal_entries")
      .select("*")
      .eq("user_id", userId)
      .eq("entry_date", entryDate)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return {
      id: String(data.id),
      userId: String(data.user_id),
      entryDate: String(data.entry_date),
      howWasToday: String(data.how_was_today ?? ""),
      wentWell: String(data.went_well ?? ""),
      distractedMe: String(data.distracted_me ?? ""),
      startingDifficult: String(data.starting_difficult ?? ""),
      tomorrowEasier: String(data.tomorrow_easier ?? ""),
      freeText: String(data.free_text ?? ""),
      createdAt: String(data.created_at),
      updatedAt: String(data.updated_at),
    };
  }

  async upsertJournalEntry(
    userId: string,
    input: Omit<JournalEntry, "id" | "userId" | "createdAt" | "updatedAt">
  ): Promise<JournalEntry> {
    const supabase = await this.client();
    const { data, error } = await supabase
      .from("journal_entries")
      .upsert(
        {
          user_id: userId,
          entry_date: input.entryDate,
          how_was_today: input.howWasToday,
          went_well: input.wentWell,
          distracted_me: input.distractedMe,
          starting_difficult: input.startingDifficult,
          tomorrow_easier: input.tomorrowEasier,
          free_text: input.freeText,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,entry_date" }
      )
      .select("*")
      .single();
    if (error) throw error;
    return {
      id: String(data.id),
      userId: String(data.user_id),
      entryDate: String(data.entry_date),
      howWasToday: String(data.how_was_today ?? ""),
      wentWell: String(data.went_well ?? ""),
      distractedMe: String(data.distracted_me ?? ""),
      startingDifficult: String(data.starting_difficult ?? ""),
      tomorrowEasier: String(data.tomorrow_easier ?? ""),
      freeText: String(data.free_text ?? ""),
      createdAt: String(data.created_at),
      updatedAt: String(data.updated_at),
    };
  }

  async listPushSubscriptions(userId: string): Promise<PushSubscriptionRecord[]> {
    const supabase = await this.client();
    const { data, error } = await supabase
      .from("push_subscriptions")
      .select("*")
      .eq("user_id", userId);
    if (error) throw error;
    return (data ?? []).map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      endpoint: String(r.endpoint),
      p256dh: String(r.p256dh),
      auth: String(r.auth),
      userAgent: String(r.user_agent ?? ""),
      createdAt: String(r.created_at),
    }));
  }

  async upsertPushSubscription(
    userId: string,
    input: Omit<PushSubscriptionRecord, "id" | "userId" | "createdAt">
  ): Promise<PushSubscriptionRecord> {
    const supabase = await this.client();
    const { data, error } = await supabase
      .from("push_subscriptions")
      .upsert(
        {
          user_id: userId,
          endpoint: input.endpoint,
          p256dh: input.p256dh,
          auth: input.auth,
          user_agent: input.userAgent,
        },
        { onConflict: "user_id,endpoint" }
      )
      .select("*")
      .single();
    if (error) throw error;
    return {
      id: String(data.id),
      userId: String(data.user_id),
      endpoint: String(data.endpoint),
      p256dh: String(data.p256dh),
      auth: String(data.auth),
      userAgent: String(data.user_agent ?? ""),
      createdAt: String(data.created_at),
    };
  }

  async deletePushSubscription(userId: string, endpoint: string): Promise<void> {
    const supabase = await this.client();
    await supabase
      .from("push_subscriptions")
      .delete()
      .eq("user_id", userId)
      .eq("endpoint", endpoint);
  }

  async listNotificationLogs(userId: string, limit = 50): Promise<NotificationLog[]> {
    const supabase = await this.client();
    const { data, error } = await supabase
      .from("notification_logs")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []).map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      channel: r.channel,
      eventType: String(r.event_type),
      status: r.status,
      recipient: String(r.recipient ?? ""),
      messagePreview: String(r.message_preview ?? ""),
      errorMessage: String(r.error_message ?? ""),
      createdAt: String(r.created_at),
    }));
  }

  async addNotificationLog(
    userId: string,
    input: Omit<NotificationLog, "id" | "userId" | "createdAt">
  ): Promise<NotificationLog> {
    const supabase = await this.client();
    const { data, error } = await supabase
      .from("notification_logs")
      .insert({
        user_id: userId,
        channel: input.channel,
        event_type: input.eventType,
        status: input.status,
        recipient: input.recipient,
        message_preview: input.messagePreview,
        error_message: input.errorMessage,
      })
      .select("*")
      .single();
    if (error) throw error;
    return {
      id: String(data.id),
      userId: String(data.user_id),
      channel: data.channel,
      eventType: String(data.event_type),
      status: data.status,
      recipient: String(data.recipient ?? ""),
      messagePreview: String(data.message_preview ?? ""),
      errorMessage: String(data.error_message ?? ""),
      createdAt: String(data.created_at),
    };
  }

  async countSentCallsSince(userId: string, isoTimestamp: string): Promise<number> {
    const supabase = await this.client();
    const { count, error } = await supabase
      .from("notification_logs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("channel", "automated_calls")
      .eq("status", "sent")
      .gte("created_at", isoTimestamp);
    if (error) throw error;
    return count ?? 0;
  }

  async exportUserBundle(userId: string): Promise<NivaExportBundle> {
    const profile = await this.getProfile(userId);
    if (!profile) throw new Error("Profile not found");
    const [
      notificationPreferences,
      habits,
      habitLogs,
      scheduleBlocks,
      journalEntries,
      aiMessages,
      consentLogs,
      notificationLogs,
    ] = await Promise.all([
      this.getNotificationPreferences(userId),
      this.listHabits(userId),
      this.listHabitLogs(userId),
      this.listScheduleBlocks(userId),
      this.listJournalEntries(userId),
      this.listAiMessages(userId, 500),
      this.getConsentLogs(userId),
      this.listNotificationLogs(userId, 500),
    ]);
    return {
      exportedAt: new Date().toISOString(),
      profile,
      notificationPreferences,
      habits,
      habitLogs,
      scheduleBlocks,
      journalEntries,
      aiMessages,
      consentLogs,
      notificationLogs,
    };
  }

  async deleteAccount(userId: string): Promise<void> {
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const admin = createSupabaseAdminClient();
      const { error } = await admin.auth.admin.deleteUser(userId);
      if (error) throw error;
      return;
    }
    const supabase = await this.client();
    await supabase.from("profiles").delete().eq("user_id", userId);
    await supabase.auth.signOut();
  }
}
