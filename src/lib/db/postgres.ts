import crypto from "node:crypto";
import { Pool } from "pg";
import { attachDatabasePool } from "@vercel/functions";
import { DEFAULT_CATEGORIES } from "@/lib/constants";
import { hashPassword, verifyPassword } from "@/lib/auth/session";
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

let poolInstance: Pool | null = null;
let schemaReadyPromise: Promise<void> | null = null;

export function getPostgresConnectionString(): string {
  return (
    process.env.DATABASE_URL_POOLED ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    ""
  );
}

export function isPostgresConfigured(): boolean {
  return Boolean(getPostgresConnectionString());
}

function getPool(): Pool {
  if (poolInstance) return poolInstance;
  const connectionString = getPostgresConnectionString();
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured");
  }
  const pool = new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 20_000,
    ssl:
      connectionString.includes("localhost") || connectionString.includes("127.0.0.1")
        ? undefined
        : { rejectUnauthorized: false },
  });
  attachDatabasePool(pool);
  poolInstance = pool;
  return pool;
}

async function ensureSchema(): Promise<Pool> {
  const pool = getPool();
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS local_users (
          id TEXT PRIMARY KEY,
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS profiles (
          user_id TEXT PRIMARY KEY REFERENCES local_users(id) ON DELETE CASCADE,
          email TEXT NOT NULL,
          display_name TEXT NOT NULL DEFAULT 'Friend',
          timezone TEXT NOT NULL DEFAULT 'UTC',
          wake_time TEXT NOT NULL DEFAULT '08:00',
          sleep_time TEXT NOT NULL DEFAULT '23:00',
          daily_routine TEXT NOT NULL DEFAULT '',
          custom_categories TEXT NOT NULL,
          ai_enabled BOOLEAN NOT NULL DEFAULT true,
          share_journal_with_ai BOOLEAN NOT NULL DEFAULT false,
          onboarding_completed BOOLEAN NOT NULL DEFAULT false,
          onboarding_skipped_sections TEXT NOT NULL DEFAULT '[]',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS notification_preferences (
          user_id TEXT PRIMARY KEY REFERENCES local_users(id) ON DELETE CASCADE,
          in_app_enabled BOOLEAN NOT NULL DEFAULT false,
          browser_enabled BOOLEAN NOT NULL DEFAULT false,
          email_reminders_enabled BOOLEAN NOT NULL DEFAULT false,
          ai_emails_enabled BOOLEAN NOT NULL DEFAULT false,
          voice_messages_enabled BOOLEAN NOT NULL DEFAULT false,
          automated_calls_enabled BOOLEAN NOT NULL DEFAULT false,
          morning_checkin_enabled BOOLEAN NOT NULL DEFAULT false,
          evening_checkin_enabled BOOLEAN NOT NULL DEFAULT false,
          weekly_summary_enabled BOOLEAN NOT NULL DEFAULT false,
          pause_all_reminders BOOLEAN NOT NULL DEFAULT false,
          frequency TEXT NOT NULL DEFAULT 'gentle',
          quiet_hours_start TEXT NOT NULL DEFAULT '22:00',
          quiet_hours_end TEXT NOT NULL DEFAULT '08:00',
          voice_id TEXT NOT NULL DEFAULT 'nova',
          phone_number TEXT NOT NULL DEFAULT '',
          daily_call_limit INTEGER NOT NULL DEFAULT 1,
          weekly_call_limit INTEGER NOT NULL DEFAULT 3,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS consent_logs (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES local_users(id) ON DELETE CASCADE,
          channel TEXT NOT NULL,
          granted BOOLEAN NOT NULL,
          explanation_shown TEXT NOT NULL,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS habits (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES local_users(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          category TEXT NOT NULL DEFAULT 'Morning Care',
          scheduled_time TEXT NOT NULL DEFAULT '09:00',
          estimated_duration_min INTEGER NOT NULL DEFAULT 15,
          priority TEXT NOT NULL DEFAULT 'medium',
          recurrence TEXT NOT NULL DEFAULT 'daily',
          custom_days TEXT NOT NULL DEFAULT '[]',
          notes TEXT NOT NULL DEFAULT '',
          sort_order INTEGER NOT NULL DEFAULT 0,
          reminder_enabled BOOLEAN NOT NULL DEFAULT false,
          reminder_minutes_before INTEGER NOT NULL DEFAULT 10,
          is_active BOOLEAN NOT NULL DEFAULT true,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS habit_logs (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES local_users(id) ON DELETE CASCADE,
          habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
          log_date TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending',
          rescheduled_to TEXT,
          notes TEXT NOT NULL DEFAULT '',
          completed_at TEXT,
          updated_at TEXT NOT NULL,
          UNIQUE (habit_id, log_date)
        );

        CREATE TABLE IF NOT EXISTS schedule_blocks (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES local_users(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          block_date TEXT NOT NULL,
          start_time TEXT NOT NULL,
          duration_min INTEGER NOT NULL DEFAULT 25,
          block_type TEXT NOT NULL DEFAULT 'task',
          habit_id TEXT REFERENCES habits(id) ON DELETE SET NULL,
          recurrence TEXT NOT NULL DEFAULT 'once',
          weekday_mask TEXT NOT NULL DEFAULT '[]',
          status TEXT NOT NULL DEFAULT 'pending',
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS ai_messages (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES local_users(id) ON DELETE CASCADE,
          role TEXT NOT NULL,
          content TEXT NOT NULL,
          metadata TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS journal_entries (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES local_users(id) ON DELETE CASCADE,
          entry_date TEXT NOT NULL,
          how_was_today TEXT NOT NULL DEFAULT '',
          went_well TEXT NOT NULL DEFAULT '',
          distracted_me TEXT NOT NULL DEFAULT '',
          starting_difficult TEXT NOT NULL DEFAULT '',
          tomorrow_easier TEXT NOT NULL DEFAULT '',
          free_text TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE (user_id, entry_date)
        );

        CREATE TABLE IF NOT EXISTS push_subscriptions (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES local_users(id) ON DELETE CASCADE,
          endpoint TEXT NOT NULL,
          p256dh TEXT NOT NULL,
          auth TEXT NOT NULL,
          user_agent TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          UNIQUE (user_id, endpoint)
        );

        CREATE TABLE IF NOT EXISTS notification_logs (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES local_users(id) ON DELETE CASCADE,
          channel TEXT NOT NULL,
          event_type TEXT NOT NULL,
          status TEXT NOT NULL,
          recipient TEXT NOT NULL DEFAULT '',
          message_preview TEXT NOT NULL DEFAULT '',
          error_message TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );
      `);
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  await schemaReadyPromise;
  return pool;
}

function nowIso(): string {
  return new Date().toISOString();
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      (out as Record<string, unknown>)[k] = v;
    }
  }
  return out;
}

function mapProfile(row: Record<string, unknown>): UserProfile {
  return {
    userId: String(row.user_id),
    email: String(row.email),
    displayName: String(row.display_name),
    timezone: String(row.timezone),
    wakeTime: String(row.wake_time),
    sleepTime: String(row.sleep_time),
    dailyRoutine: String(row.daily_routine),
    customCategories: JSON.parse(String(row.custom_categories || "[]")),
    aiEnabled: Boolean(row.ai_enabled),
    shareJournalWithAi: Boolean(row.share_journal_with_ai),
    onboardingCompleted: Boolean(row.onboarding_completed),
    onboardingSkippedSections: JSON.parse(String(row.onboarding_skipped_sections || "[]")),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapPrefs(row: Record<string, unknown>): NotificationPreferences {
  return {
    userId: String(row.user_id),
    inAppEnabled: Boolean(row.in_app_enabled),
    browserEnabled: Boolean(row.browser_enabled),
    emailRemindersEnabled: Boolean(row.email_reminders_enabled),
    aiEmailsEnabled: Boolean(row.ai_emails_enabled),
    voiceMessagesEnabled: Boolean(row.voice_messages_enabled),
    automatedCallsEnabled: Boolean(row.automated_calls_enabled),
    morningCheckinEnabled: Boolean(row.morning_checkin_enabled),
    eveningCheckinEnabled: Boolean(row.evening_checkin_enabled),
    weeklySummaryEnabled: Boolean(row.weekly_summary_enabled),
    pauseAllReminders: Boolean(row.pause_all_reminders),
    frequency: row.frequency as NotificationPreferences["frequency"],
    quietHoursStart: String(row.quiet_hours_start),
    quietHoursEnd: String(row.quiet_hours_end),
    voiceId: String(row.voice_id),
    phoneNumber: String(row.phone_number),
    dailyCallLimit: Number(row.daily_call_limit),
    weeklyCallLimit: Number(row.weekly_call_limit),
    updatedAt: String(row.updated_at),
  };
}

function mapHabit(row: Record<string, unknown>): Habit {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    name: String(row.name),
    description: String(row.description),
    category: String(row.category),
    scheduledTime: String(row.scheduled_time),
    estimatedDurationMin: Number(row.estimated_duration_min),
    priority: row.priority as Habit["priority"],
    recurrence: row.recurrence as Habit["recurrence"],
    customDays: JSON.parse(String(row.custom_days || "[]")),
    notes: String(row.notes),
    sortOrder: Number(row.sort_order),
    reminderEnabled: Boolean(row.reminder_enabled),
    reminderMinutesBefore: Number(row.reminder_minutes_before),
    isActive: Boolean(row.is_active),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapHabitLog(row: Record<string, unknown>): HabitLog {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    habitId: String(row.habit_id),
    logDate: String(row.log_date),
    status: row.status as HabitLog["status"],
    rescheduledTo: row.rescheduled_to ? String(row.rescheduled_to) : null,
    notes: String(row.notes),
    completedAt: row.completed_at ? String(row.completed_at) : null,
    updatedAt: String(row.updated_at),
  };
}

function mapBlock(row: Record<string, unknown>): ScheduleBlock {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    title: String(row.title),
    description: String(row.description),
    blockDate: String(row.block_date),
    startTime: String(row.start_time),
    durationMin: Number(row.duration_min),
    blockType: row.block_type as ScheduleBlock["blockType"],
    habitId: row.habit_id ? String(row.habit_id) : null,
    recurrence: row.recurrence as ScheduleBlock["recurrence"],
    weekdayMask: JSON.parse(String(row.weekday_mask || "[]")),
    status: row.status as ScheduleBlock["status"],
    sortOrder: Number(row.sort_order),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapAiMessage(row: Record<string, unknown>): AiMessage {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    role: row.role as AiMessage["role"],
    content: String(row.content),
    metadata: JSON.parse(String(row.metadata || "{}")),
    createdAt: String(row.created_at),
  };
}

function mapJournal(row: Record<string, unknown>): JournalEntry {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    entryDate: String(row.entry_date),
    howWasToday: String(row.how_was_today),
    wentWell: String(row.went_well),
    distractedMe: String(row.distracted_me),
    startingDifficult: String(row.starting_difficult),
    tomorrowEasier: String(row.tomorrow_easier),
    freeText: String(row.free_text),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export class PostgresRepository implements NivaRepository {
  async createUser(email: string, password: string, displayName?: string): Promise<AuthUser> {
    const pool = await ensureSchema();
    const normalizedEmail = email.trim().toLowerCase();
    const existing = await pool.query("SELECT id FROM local_users WHERE email = $1", [
      normalizedEmail,
    ]);
    if (existing.rows.length > 0) {
      throw new Error("EMAIL_EXISTS");
    }

    const userId = crypto.randomUUID();
    const now = nowIso();
    const passwordHash = hashPassword(password);
    const client = await pool.connect();

    try {
      await client.query("BEGIN");
      await client.query(
        "INSERT INTO local_users (id, email, password_hash, created_at) VALUES ($1, $2, $3, $4)",
        [userId, normalizedEmail, passwordHash, now]
      );
      await client.query(
        `INSERT INTO profiles (
          user_id, email, display_name, timezone, wake_time, sleep_time,
          daily_routine, custom_categories, ai_enabled, share_journal_with_ai,
          onboarding_completed, onboarding_skipped_sections, created_at, updated_at
        ) VALUES ($1, $2, $3, 'UTC', '08:00', '23:00', '', $4, true, false, false, '[]', $5, $6)`,
        [
          userId,
          normalizedEmail,
          displayName?.trim() || normalizedEmail.split("@")[0] || "Friend",
          JSON.stringify(DEFAULT_CATEGORIES),
          now,
          now,
        ]
      );
      await client.query(
        `INSERT INTO notification_preferences (
          user_id, in_app_enabled, browser_enabled, email_reminders_enabled,
          ai_emails_enabled, voice_messages_enabled, automated_calls_enabled,
          morning_checkin_enabled, evening_checkin_enabled, weekly_summary_enabled,
          pause_all_reminders, frequency, quiet_hours_start, quiet_hours_end,
          voice_id, phone_number, daily_call_limit, weekly_call_limit, updated_at
        ) VALUES ($1, false, false, false, false, false, false, false, false, false, false, 'gentle', '22:00', '08:00', 'nova', '', 1, 3, $2)`,
        [userId, now]
      );
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }

    return { userId, email: normalizedEmail };
  }

  async verifyUserCredentials(email: string, password: string): Promise<AuthUser | null> {
    const pool = await ensureSchema();
    const normalizedEmail = email.trim().toLowerCase();
    const res = await pool.query(
      "SELECT id, email, password_hash FROM local_users WHERE email = $1",
      [normalizedEmail]
    );
    const row = res.rows[0];
    if (!row) return null;
    if (!verifyPassword(password, String(row.password_hash))) return null;
    return { userId: String(row.id), email: String(row.email) };
  }

  async listAllUsersWithAutoNotify(): Promise<UserProfile[]> {
    const pool = await ensureSchema();
    const res = await pool.query("SELECT * FROM profiles");
    return res.rows.map(mapProfile);
  }

  async getProfile(userId: string): Promise<UserProfile | null> {
    const pool = await ensureSchema();
    const res = await pool.query("SELECT * FROM profiles WHERE user_id = $1", [userId]);
    return res.rows[0] ? mapProfile(res.rows[0]) : null;
  }

  async ensureProfile(userId: string, email: string, displayName?: string): Promise<UserProfile> {
    const existing = await this.getProfile(userId);
    if (existing) return existing;
    const pool = await ensureSchema();
    const now = nowIso();
    await pool.query(
      `INSERT INTO profiles (
        user_id, email, display_name, timezone, wake_time, sleep_time,
        daily_routine, custom_categories, ai_enabled, share_journal_with_ai,
        onboarding_completed, onboarding_skipped_sections, created_at, updated_at
      ) VALUES ($1, $2, $3, 'UTC', '08:00', '23:00', '', $4, true, false, false, '[]', $5, $6)
      ON CONFLICT (user_id) DO NOTHING`,
      [
        userId,
        email,
        displayName || email.split("@")[0] || "Friend",
        JSON.stringify(DEFAULT_CATEGORIES),
        now,
        now,
      ]
    );
    const created = await this.getProfile(userId);
    if (!created) throw new Error("Failed to ensure profile");
    return created;
  }

  async updateProfile(userId: string, patch: Partial<UserProfile>): Promise<UserProfile> {
    const pool = await ensureSchema();
    const current = await this.getProfile(userId);
    if (!current) throw new Error("Profile not found");

    const updated: UserProfile = {
      ...current,
      ...stripUndefined(patch),
      updatedAt: nowIso(),
    };

    await pool.query(
      `UPDATE profiles SET
        display_name = $1, timezone = $2, wake_time = $3, sleep_time = $4,
        daily_routine = $5, custom_categories = $6, ai_enabled = $7,
        share_journal_with_ai = $8, onboarding_completed = $9,
        onboarding_skipped_sections = $10, updated_at = $11
      WHERE user_id = $12`,
      [
        updated.displayName,
        updated.timezone,
        updated.wakeTime,
        updated.sleepTime,
        updated.dailyRoutine,
        JSON.stringify(updated.customCategories),
        updated.aiEnabled,
        updated.shareJournalWithAi,
        updated.onboardingCompleted,
        JSON.stringify(updated.onboardingSkippedSections),
        updated.updatedAt,
        userId,
      ]
    );

    return updated;
  }

  async getNotificationPreferences(userId: string): Promise<NotificationPreferences> {
    const pool = await ensureSchema();
    let res = await pool.query("SELECT * FROM notification_preferences WHERE user_id = $1", [
      userId,
    ]);
    if (res.rows.length === 0) {
      await pool.query(
        `INSERT INTO notification_preferences (user_id, updated_at) VALUES ($1, $2)
         ON CONFLICT (user_id) DO NOTHING`,
        [userId, nowIso()]
      );
      res = await pool.query("SELECT * FROM notification_preferences WHERE user_id = $1", [
        userId,
      ]);
    }
    return mapPrefs(res.rows[0]);
  }

  async updateNotificationPreferences(
    userId: string,
    patch: Partial<NotificationPreferences>
  ): Promise<NotificationPreferences> {
    const pool = await ensureSchema();
    const current = await this.getNotificationPreferences(userId);
    const updated: NotificationPreferences = {
      ...current,
      ...stripUndefined(patch),
      updatedAt: nowIso(),
    };

    await pool.query(
      `UPDATE notification_preferences SET
        in_app_enabled = $1, browser_enabled = $2, email_reminders_enabled = $3,
        ai_emails_enabled = $4, voice_messages_enabled = $5, automated_calls_enabled = $6,
        morning_checkin_enabled = $7, evening_checkin_enabled = $8, weekly_summary_enabled = $9,
        pause_all_reminders = $10, frequency = $11, quiet_hours_start = $12,
        quiet_hours_end = $13, voice_id = $14, phone_number = $15,
        daily_call_limit = $16, weekly_call_limit = $17, updated_at = $18
      WHERE user_id = $19`,
      [
        updated.inAppEnabled,
        updated.browserEnabled,
        updated.emailRemindersEnabled,
        updated.aiEmailsEnabled,
        updated.voiceMessagesEnabled,
        updated.automatedCallsEnabled,
        updated.morningCheckinEnabled,
        updated.eveningCheckinEnabled,
        updated.weeklySummaryEnabled,
        updated.pauseAllReminders,
        updated.frequency,
        updated.quietHoursStart,
        updated.quietHoursEnd,
        updated.voiceId,
        updated.phoneNumber,
        updated.dailyCallLimit,
        updated.weeklyCallLimit,
        updated.updatedAt,
        userId,
      ]
    );
    return updated;
  }

  async addConsentLog(
    userId: string,
    entry: Omit<ConsentLog, "id" | "userId" | "createdAt">
  ): Promise<ConsentLog> {
    const pool = await ensureSchema();
    const log: ConsentLog = {
      id: crypto.randomUUID(),
      userId,
      channel: entry.channel,
      granted: entry.granted,
      explanationShown: entry.explanationShown,
      createdAt: nowIso(),
    };
    await pool.query(
      "INSERT INTO consent_logs (id, user_id, channel, granted, explanation_shown, created_at) VALUES ($1, $2, $3, $4, $5, $6)",
      [log.id, log.userId, log.channel, log.granted, log.explanationShown, log.createdAt]
    );
    return log;
  }

  async getConsentLogs(userId: string): Promise<ConsentLog[]> {
    const pool = await ensureSchema();
    const res = await pool.query(
      "SELECT * FROM consent_logs WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100",
      [userId]
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      channel: r.channel as ConsentLog["channel"],
      granted: Boolean(r.granted),
      explanationShown: String(r.explanation_shown),
      createdAt: String(r.created_at),
    }));
  }

  async listHabits(userId: string): Promise<Habit[]> {
    const pool = await ensureSchema();
    const res = await pool.query(
      "SELECT * FROM habits WHERE user_id = $1 ORDER BY sort_order ASC, scheduled_time ASC",
      [userId]
    );
    return res.rows.map(mapHabit);
  }

  async createHabit(
    userId: string,
    input: Omit<Habit, "id" | "userId" | "sortOrder" | "isActive" | "createdAt" | "updatedAt">
  ): Promise<Habit> {
    const pool = await ensureSchema();
    const maxRes = await pool.query(
      "SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM habits WHERE user_id = $1",
      [userId]
    );
    const now = nowIso();
    const habit: Habit = {
      id: crypto.randomUUID(),
      userId,
      ...input,
      sortOrder: Number(maxRes.rows[0]?.max_order ?? -1) + 1,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    await pool.query(
      `INSERT INTO habits (
        id, user_id, name, description, category, scheduled_time,
        estimated_duration_min, priority, recurrence, custom_days, notes,
        sort_order, reminder_enabled, reminder_minutes_before, is_active,
        created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
      [
        habit.id,
        habit.userId,
        habit.name,
        habit.description,
        habit.category,
        habit.scheduledTime,
        habit.estimatedDurationMin,
        habit.priority,
        habit.recurrence,
        JSON.stringify(habit.customDays),
        habit.notes,
        habit.sortOrder,
        habit.reminderEnabled,
        habit.reminderMinutesBefore,
        true,
        habit.createdAt,
        habit.updatedAt,
      ]
    );
    return habit;
  }

  async updateHabit(userId: string, habitId: string, patch: Partial<Habit>): Promise<Habit | null> {
    const pool = await ensureSchema();
    const res = await pool.query("SELECT * FROM habits WHERE id = $1 AND user_id = $2", [
      habitId,
      userId,
    ]);
    if (res.rows.length === 0) return null;
    const current = mapHabit(res.rows[0]);
    const updated: Habit = { ...current, ...stripUndefined(patch), updatedAt: nowIso() };
    await pool.query(
      `UPDATE habits SET
        name = $1, description = $2, category = $3, scheduled_time = $4,
        estimated_duration_min = $5, priority = $6, recurrence = $7, custom_days = $8,
        notes = $9, sort_order = $10, reminder_enabled = $11, reminder_minutes_before = $12,
        is_active = $13, updated_at = $14
      WHERE id = $15 AND user_id = $16`,
      [
        updated.name,
        updated.description,
        updated.category,
        updated.scheduledTime,
        updated.estimatedDurationMin,
        updated.priority,
        updated.recurrence,
        JSON.stringify(updated.customDays),
        updated.notes,
        updated.sortOrder,
        updated.reminderEnabled,
        updated.reminderMinutesBefore,
        updated.isActive,
        updated.updatedAt,
        habitId,
        userId,
      ]
    );
    return updated;
  }

  async deleteHabit(userId: string, habitId: string): Promise<boolean> {
    const pool = await ensureSchema();
    const res = await pool.query("DELETE FROM habits WHERE id = $1 AND user_id = $2", [
      habitId,
      userId,
    ]);
    return (res.rowCount ?? 0) > 0;
  }

  async reorderHabits(userId: string, orderedIds: string[]): Promise<void> {
    const pool = await ensureSchema();
    const now = nowIso();
    await Promise.all(
      orderedIds.map((id, idx) =>
        pool.query(
          "UPDATE habits SET sort_order = $1, updated_at = $2 WHERE id = $3 AND user_id = $4",
          [idx, now, id, userId]
        )
      )
    );
  }

  async listHabitLogs(userId: string, startDate?: string, endDate?: string): Promise<HabitLog[]> {
    const pool = await ensureSchema();
    let sql = "SELECT * FROM habit_logs WHERE user_id = $1";
    const params: unknown[] = [userId];
    if (startDate) {
      params.push(startDate);
      sql += ` AND log_date >= $${params.length}`;
    }
    if (endDate) {
      params.push(endDate);
      sql += ` AND log_date <= $${params.length}`;
    }
    sql += " ORDER BY log_date DESC";
    const res = await pool.query(sql, params);
    return res.rows.map(mapHabitLog);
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
    const pool = await ensureSchema();
    const habitCheck = await pool.query("SELECT id FROM habits WHERE id = $1 AND user_id = $2", [
      input.habitId,
      userId,
    ]);
    if (habitCheck.rows.length === 0) throw new Error("Habit not found");

    const now = nowIso();
    const completedAt = input.status === "completed" ? now : null;
    const existing = await pool.query(
      "SELECT * FROM habit_logs WHERE habit_id = $1 AND log_date = $2 AND user_id = $3",
      [input.habitId, input.logDate, userId]
    );

    if (existing.rows.length > 0) {
      const row = existing.rows[0];
      await pool.query(
        `UPDATE habit_logs SET status = $1, rescheduled_to = $2, notes = $3, completed_at = $4, updated_at = $5
         WHERE id = $6 AND user_id = $7`,
        [
          input.status,
          input.rescheduledTo ?? null,
          input.notes ?? String(row.notes || ""),
          completedAt,
          now,
          row.id,
          userId,
        ]
      );
      const updated = await pool.query("SELECT * FROM habit_logs WHERE id = $1", [row.id]);
      return mapHabitLog(updated.rows[0]);
    }

    const log: HabitLog = {
      id: crypto.randomUUID(),
      userId,
      habitId: input.habitId,
      logDate: input.logDate,
      status: input.status,
      rescheduledTo: input.rescheduledTo ?? null,
      notes: input.notes ?? "",
      completedAt,
      updatedAt: now,
    };
    await pool.query(
      `INSERT INTO habit_logs (id, user_id, habit_id, log_date, status, rescheduled_to, notes, completed_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        log.id,
        log.userId,
        log.habitId,
        log.logDate,
        log.status,
        log.rescheduledTo,
        log.notes,
        log.completedAt,
        log.updatedAt,
      ]
    );
    return log;
  }

  async listScheduleBlocks(
    userId: string,
    startDate?: string,
    endDate?: string
  ): Promise<ScheduleBlock[]> {
    const pool = await ensureSchema();
    let sql = "SELECT * FROM schedule_blocks WHERE user_id = $1";
    const params: unknown[] = [userId];
    if (startDate && endDate) {
      params.push(startDate, endDate);
      sql += " AND (block_date BETWEEN $2 AND $3 OR recurrence != 'once')";
    } else if (startDate) {
      params.push(startDate);
      sql += " AND (block_date >= $2 OR recurrence != 'once')";
    }
    sql += " ORDER BY start_time ASC, sort_order ASC";
    const res = await pool.query(sql, params);
    return res.rows.map(mapBlock);
  }

  async createScheduleBlock(
    userId: string,
    input: Omit<ScheduleBlock, "id" | "userId" | "sortOrder" | "createdAt" | "updatedAt">
  ): Promise<ScheduleBlock> {
    const pool = await ensureSchema();
    const maxRes = await pool.query(
      "SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM schedule_blocks WHERE user_id = $1",
      [userId]
    );
    const now = nowIso();
    const block: ScheduleBlock = {
      id: crypto.randomUUID(),
      userId,
      ...input,
      sortOrder: Number(maxRes.rows[0]?.max_order ?? -1) + 1,
      createdAt: now,
      updatedAt: now,
    };
    await pool.query(
      `INSERT INTO schedule_blocks (
        id, user_id, title, description, block_date, start_time, duration_min,
        block_type, habit_id, recurrence, weekday_mask, status, sort_order,
        created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [
        block.id,
        block.userId,
        block.title,
        block.description,
        block.blockDate,
        block.startTime,
        block.durationMin,
        block.blockType,
        block.habitId,
        block.recurrence,
        JSON.stringify(block.weekdayMask),
        block.status,
        block.sortOrder,
        block.createdAt,
        block.updatedAt,
      ]
    );
    return block;
  }

  async updateScheduleBlock(
    userId: string,
    blockId: string,
    patch: Partial<ScheduleBlock>
  ): Promise<ScheduleBlock | null> {
    const pool = await ensureSchema();
    const res = await pool.query("SELECT * FROM schedule_blocks WHERE id = $1 AND user_id = $2", [
      blockId,
      userId,
    ]);
    if (res.rows.length === 0) return null;
    const current = mapBlock(res.rows[0]);
    const updated: ScheduleBlock = { ...current, ...stripUndefined(patch), updatedAt: nowIso() };
    await pool.query(
      `UPDATE schedule_blocks SET
        title = $1, description = $2, block_date = $3, start_time = $4, duration_min = $5,
        block_type = $6, habit_id = $7, recurrence = $8, weekday_mask = $9, status = $10,
        sort_order = $11, updated_at = $12
      WHERE id = $13 AND user_id = $14`,
      [
        updated.title,
        updated.description,
        updated.blockDate,
        updated.startTime,
        updated.durationMin,
        updated.blockType,
        updated.habitId,
        updated.recurrence,
        JSON.stringify(updated.weekdayMask),
        updated.status,
        updated.sortOrder,
        updated.updatedAt,
        blockId,
        userId,
      ]
    );
    return updated;
  }

  async deleteScheduleBlock(userId: string, blockId: string): Promise<boolean> {
    const pool = await ensureSchema();
    const res = await pool.query("DELETE FROM schedule_blocks WHERE id = $1 AND user_id = $2", [
      blockId,
      userId,
    ]);
    return (res.rowCount ?? 0) > 0;
  }

  async reorderScheduleBlocks(userId: string, orderedIds: string[]): Promise<void> {
    const pool = await ensureSchema();
    const now = nowIso();
    await Promise.all(
      orderedIds.map((id, idx) =>
        pool.query(
          "UPDATE schedule_blocks SET sort_order = $1, updated_at = $2 WHERE id = $3 AND user_id = $4",
          [idx, now, id, userId]
        )
      )
    );
  }

  async listAiMessages(userId: string, limit = 50): Promise<AiMessage[]> {
    const pool = await ensureSchema();
    const res = await pool.query(
      "SELECT * FROM ai_messages WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2",
      [userId, limit]
    );
    return res.rows.reverse().map(mapAiMessage);
  }

  async addAiMessage(
    userId: string,
    input: Omit<AiMessage, "id" | "userId" | "createdAt">
  ): Promise<AiMessage> {
    const pool = await ensureSchema();
    const msg: AiMessage = {
      id: crypto.randomUUID(),
      userId,
      role: input.role,
      content: input.content,
      metadata: input.metadata ?? {},
      createdAt: nowIso(),
    };
    await pool.query(
      "INSERT INTO ai_messages (id, user_id, role, content, metadata, created_at) VALUES ($1, $2, $3, $4, $5, $6)",
      [msg.id, msg.userId, msg.role, msg.content, JSON.stringify(msg.metadata), msg.createdAt]
    );
    return msg;
  }

  async clearAiMessages(userId: string): Promise<void> {
    const pool = await ensureSchema();
    await pool.query("DELETE FROM ai_messages WHERE user_id = $1", [userId]);
  }

  async listJournalEntries(userId: string): Promise<JournalEntry[]> {
    const pool = await ensureSchema();
    const res = await pool.query(
      "SELECT * FROM journal_entries WHERE user_id = $1 ORDER BY entry_date DESC",
      [userId]
    );
    return res.rows.map(mapJournal);
  }

  async getJournalEntryByDate(userId: string, entryDate: string): Promise<JournalEntry | null> {
    const pool = await ensureSchema();
    const res = await pool.query(
      "SELECT * FROM journal_entries WHERE user_id = $1 AND entry_date = $2",
      [userId, entryDate]
    );
    return res.rows[0] ? mapJournal(res.rows[0]) : null;
  }

  async upsertJournalEntry(
    userId: string,
    input: Omit<JournalEntry, "id" | "userId" | "createdAt" | "updatedAt">
  ): Promise<JournalEntry> {
    const pool = await ensureSchema();
    const now = nowIso();
    const existing = await this.getJournalEntryByDate(userId, input.entryDate);
    if (existing) {
      await pool.query(
        `UPDATE journal_entries SET
          how_was_today = $1, went_well = $2, distracted_me = $3,
          starting_difficult = $4, tomorrow_easier = $5, free_text = $6, updated_at = $7
        WHERE id = $8 AND user_id = $9`,
        [
          input.howWasToday,
          input.wentWell,
          input.distractedMe,
          input.startingDifficult,
          input.tomorrowEasier,
          input.freeText,
          now,
          existing.id,
          userId,
        ]
      );
      return { ...existing, ...input, updatedAt: now };
    }

    const entry: JournalEntry = {
      id: crypto.randomUUID(),
      userId,
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    await pool.query(
      `INSERT INTO journal_entries (
        id, user_id, entry_date, how_was_today, went_well, distracted_me,
        starting_difficult, tomorrow_easier, free_text, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        entry.id,
        entry.userId,
        entry.entryDate,
        entry.howWasToday,
        entry.wentWell,
        entry.distractedMe,
        entry.startingDifficult,
        entry.tomorrowEasier,
        entry.freeText,
        entry.createdAt,
        entry.updatedAt,
      ]
    );
    return entry;
  }

  async listPushSubscriptions(userId: string): Promise<PushSubscriptionRecord[]> {
    const pool = await ensureSchema();
    const res = await pool.query("SELECT * FROM push_subscriptions WHERE user_id = $1", [userId]);
    return res.rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      endpoint: String(r.endpoint),
      p256dh: String(r.p256dh),
      auth: String(r.auth),
      userAgent: String(r.user_agent),
      createdAt: String(r.created_at),
    }));
  }

  async upsertPushSubscription(
    userId: string,
    input: Omit<PushSubscriptionRecord, "id" | "userId" | "createdAt">
  ): Promise<PushSubscriptionRecord> {
    const pool = await ensureSchema();
    const existing = await pool.query(
      "SELECT * FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2",
      [userId, input.endpoint]
    );
    const now = nowIso();
    if (existing.rows.length > 0) {
      const row = existing.rows[0];
      await pool.query(
        "UPDATE push_subscriptions SET p256dh = $1, auth = $2, user_agent = $3 WHERE id = $4",
        [input.p256dh, input.auth, input.userAgent, row.id]
      );
      return {
        id: String(row.id),
        userId,
        ...input,
        createdAt: String(row.created_at),
      };
    }

    const sub: PushSubscriptionRecord = {
      id: crypto.randomUUID(),
      userId,
      ...input,
      createdAt: now,
    };
    await pool.query(
      "INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, user_agent, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)",
      [sub.id, sub.userId, sub.endpoint, sub.p256dh, sub.auth, sub.userAgent, sub.createdAt]
    );
    return sub;
  }

  async deletePushSubscription(userId: string, endpoint: string): Promise<void> {
    const pool = await ensureSchema();
    await pool.query("DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2", [
      userId,
      endpoint,
    ]);
  }

  async listNotificationLogs(userId: string, limit = 50): Promise<NotificationLog[]> {
    const pool = await ensureSchema();
    const res = await pool.query(
      "SELECT * FROM notification_logs WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2",
      [userId, limit]
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      channel: r.channel as NotificationLog["channel"],
      eventType: String(r.event_type),
      status: r.status as NotificationLog["status"],
      recipient: String(r.recipient),
      messagePreview: String(r.message_preview),
      errorMessage: String(r.error_message),
      createdAt: String(r.created_at),
    }));
  }

  async addNotificationLog(
    userId: string,
    input: Omit<NotificationLog, "id" | "userId" | "createdAt">
  ): Promise<NotificationLog> {
    const pool = await ensureSchema();
    const log: NotificationLog = {
      id: crypto.randomUUID(),
      userId,
      ...input,
      createdAt: nowIso(),
    };
    await pool.query(
      `INSERT INTO notification_logs (
        id, user_id, channel, event_type, status, recipient, message_preview, error_message, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        log.id,
        log.userId,
        log.channel,
        log.eventType,
        log.status,
        log.recipient,
        log.messagePreview,
        log.errorMessage,
        log.createdAt,
      ]
    );
    return log;
  }

  async countSentCallsSince(userId: string, isoTimestamp: string): Promise<number> {
    const pool = await ensureSchema();
    const res = await pool.query(
      "SELECT COUNT(*)::int AS cnt FROM notification_logs WHERE user_id = $1 AND channel = 'automated_calls' AND status = 'sent' AND created_at >= $2",
      [userId, isoTimestamp]
    );
    return Number(res.rows[0]?.cnt ?? 0);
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
      exportedAt: nowIso(),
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
    const pool = await ensureSchema();
    await pool.query("DELETE FROM local_users WHERE id = $1", [userId]);
  }
}
