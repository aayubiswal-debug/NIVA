import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import initSqlJs, { type Database as SqlJsDatabase, type SqlValue } from "sql.js";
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

class SqliteStatementWrapper {
  constructor(
    private readonly adapter: SqliteAdapter,
    private readonly sql: string
  ) {}

  private normalizeParams(params: unknown[]): SqlValue[] {
    return params.map((p) => (p === undefined ? null : (p as SqlValue)));
  }

  get(...params: unknown[]): Record<string, unknown> | undefined {
    const stmt = this.adapter.raw.prepare(this.sql);
    try {
      stmt.bind(this.normalizeParams(params));
      if (!stmt.step()) return undefined;
      return stmt.getAsObject() as Record<string, unknown>;
    } finally {
      stmt.free();
    }
  }

  all(...params: unknown[]): Record<string, unknown>[] {
    const stmt = this.adapter.raw.prepare(this.sql);
    try {
      stmt.bind(this.normalizeParams(params));
      const rows: Record<string, unknown>[] = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as Record<string, unknown>);
      }
      return rows;
    } finally {
      stmt.free();
    }
  }

  run(...params: unknown[]): { changes: number } {
    const stmt = this.adapter.raw.prepare(this.sql);
    try {
      stmt.bind(this.normalizeParams(params));
      stmt.step();
    } finally {
      stmt.free();
    }
    const changes = this.adapter.raw.getRowsModified();
    if (!this.adapter.inTransaction) {
      this.adapter.persist();
    }
    return { changes };
  }
}

class SqliteAdapter {
  inTransaction = false;

  constructor(
    public readonly raw: SqlJsDatabase,
    private readonly dbPath: string
  ) {}

  exec(sql: string): void {
    this.raw.exec(sql);
    if (!this.inTransaction) {
      this.persist();
    }
  }

  prepare(sql: string): SqliteStatementWrapper {
    return new SqliteStatementWrapper(this, sql);
  }

  transaction<T>(fn: () => T): () => T {
    return () => {
      this.raw.exec("BEGIN");
      this.inTransaction = true;
      try {
        const res = fn();
        this.raw.exec("COMMIT");
        this.inTransaction = false;
        this.persist();
        return res;
      } catch (err) {
        this.inTransaction = false;
        try {
          this.raw.exec("ROLLBACK");
        } catch {
          // Ignore rollback error
        }
        throw err;
      }
    };
  }

  persist(): void {
    if (this.dbPath === ":memory:") return;
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    const data = this.raw.export();
    fs.writeFileSync(this.dbPath, Buffer.from(data));
  }

  close(): void {
    this.raw.close();
  }
}

let dbPromise: Promise<SqliteAdapter> | null = null;
let dbInstance: SqliteAdapter | null = null;

function getDbPath(): string {
  if (process.env.NIVA_DB_PATH) return process.env.NIVA_DB_PATH;
  if (process.env.VERCEL) return path.join(os.tmpdir(), "niva.db");
  return path.join(process.cwd(), "data", "niva.db");
}

function resolveWasmBinary(): Uint8Array | undefined {
  const candidates = [
    path.join(process.cwd(), "node_modules", "sql.js", "dist", "sql-wasm.wasm"),
    path.join(process.cwd(), ".next", "server", "chunks", "sql-wasm.wasm"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return fs.readFileSync(candidate);
    }
  }
  return undefined;
}

export async function getSqliteDb(): Promise<SqliteAdapter> {
  if (dbInstance) return dbInstance;
  if (!dbPromise) {
    dbPromise = (async () => {
      const dbPath = getDbPath();
      const wasmBinary = resolveWasmBinary();
      const SQL = await initSqlJs(
        wasmBinary
          ? { wasmBinary: wasmBinary.buffer.slice(wasmBinary.byteOffset, wasmBinary.byteOffset + wasmBinary.byteLength) as ArrayBuffer }
          : {
              locateFile: (file) =>
                path.join(process.cwd(), "node_modules", "sql.js", "dist", file),
            }
      );

      let rawDb: SqlJsDatabase;
      if (dbPath !== ":memory:" && fs.existsSync(dbPath)) {
        const fileBuf = fs.readFileSync(dbPath);
        rawDb = new SQL.Database(new Uint8Array(fileBuf));
      } else {
        rawDb = new SQL.Database();
      }

      const adapter = new SqliteAdapter(rawDb, dbPath);
      adapter.raw.exec("PRAGMA foreign_keys = ON;");
      initSchema(adapter);
      dbInstance = adapter;
      return adapter;
    })();
  }
  return dbPromise;
}

export function resetSqliteInstanceForTests(customPath?: string): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
  dbPromise = null;
  if (customPath) {
    process.env.NIVA_DB_PATH = customPath;
  }
}

function initSchema(db: SqliteAdapter): void {
  db.exec(`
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
      ai_enabled INTEGER NOT NULL DEFAULT 1,
      share_journal_with_ai INTEGER NOT NULL DEFAULT 0,
      onboarding_completed INTEGER NOT NULL DEFAULT 0,
      onboarding_skipped_sections TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notification_preferences (
      user_id TEXT PRIMARY KEY REFERENCES local_users(id) ON DELETE CASCADE,
      in_app_enabled INTEGER NOT NULL DEFAULT 0,
      browser_enabled INTEGER NOT NULL DEFAULT 0,
      email_reminders_enabled INTEGER NOT NULL DEFAULT 0,
      ai_emails_enabled INTEGER NOT NULL DEFAULT 0,
      voice_messages_enabled INTEGER NOT NULL DEFAULT 0,
      automated_calls_enabled INTEGER NOT NULL DEFAULT 0,
      morning_checkin_enabled INTEGER NOT NULL DEFAULT 0,
      evening_checkin_enabled INTEGER NOT NULL DEFAULT 0,
      weekly_summary_enabled INTEGER NOT NULL DEFAULT 0,
      pause_all_reminders INTEGER NOT NULL DEFAULT 0,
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
      granted INTEGER NOT NULL,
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
      reminder_enabled INTEGER NOT NULL DEFAULT 0,
      reminder_minutes_before INTEGER NOT NULL DEFAULT 10,
      is_active INTEGER NOT NULL DEFAULT 1,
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

function mapNotificationPrefs(row: Record<string, unknown>): NotificationPreferences {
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

function mapScheduleBlock(row: Record<string, unknown>): ScheduleBlock {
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

function mapJournalEntry(row: Record<string, unknown>): JournalEntry {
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

export class LocalSqliteRepository implements NivaRepository {
  async createUser(email: string, password: string, displayName?: string): Promise<AuthUser> {
    const db = await getSqliteDb();
    const normalizedEmail = email.trim().toLowerCase();
    const existing = db
      .prepare("SELECT id FROM local_users WHERE email = ?")
      .get(normalizedEmail) as { id: string } | undefined;
    if (existing) {
      throw new Error("EMAIL_EXISTS");
    }

    const userId = crypto.randomUUID();
    const now = nowIso();
    const passwordHash = hashPassword(password);

    const tx = db.transaction(() => {
      db.prepare(
        "INSERT INTO local_users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)"
      ).run(userId, normalizedEmail, passwordHash, now);

      db.prepare(
        `INSERT INTO profiles (
          user_id, email, display_name, timezone, wake_time, sleep_time,
          daily_routine, custom_categories, ai_enabled, share_journal_with_ai,
          onboarding_completed, onboarding_skipped_sections, created_at, updated_at
        ) VALUES (?, ?, ?, 'UTC', '08:00', '23:00', '', ?, 1, 0, 0, '[]', ?, ?)`
      ).run(
        userId,
        normalizedEmail,
        displayName?.trim() || normalizedEmail.split("@")[0] || "Friend",
        JSON.stringify(DEFAULT_CATEGORIES),
        now,
        now
      );

      // Every external communication feature defaults to OFF (0)
      db.prepare(
        `INSERT INTO notification_preferences (
          user_id, in_app_enabled, browser_enabled, email_reminders_enabled,
          ai_emails_enabled, voice_messages_enabled, automated_calls_enabled,
          morning_checkin_enabled, evening_checkin_enabled, weekly_summary_enabled,
          pause_all_reminders, frequency, quiet_hours_start, quiet_hours_end,
          voice_id, phone_number, daily_call_limit, weekly_call_limit, updated_at
        ) VALUES (?, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 'gentle', '22:00', '08:00', 'nova', '', 1, 3, ?)`
      ).run(userId, now);
    });

    tx();
    return { userId, email: normalizedEmail };
  }

  async verifyUserCredentials(email: string, password: string): Promise<AuthUser | null> {
    const db = await getSqliteDb();
    const normalizedEmail = email.trim().toLowerCase();
    const row = db
      .prepare("SELECT id, email, password_hash FROM local_users WHERE email = ?")
      .get(normalizedEmail) as { id: string; email: string; password_hash: string } | undefined;
    if (!row) return null;
    if (!verifyPassword(password, row.password_hash)) return null;
    return { userId: row.id, email: row.email };
  }

  async listAllUsersWithAutoNotify(): Promise<UserProfile[]> {
    const db = await getSqliteDb();
    const rows = db.prepare("SELECT * FROM profiles").all();
    return rows.map(mapProfile);
  }

  async getProfile(userId: string): Promise<UserProfile | null> {
    const db = await getSqliteDb();
    const row = db.prepare("SELECT * FROM profiles WHERE user_id = ?").get(userId);
    return row ? mapProfile(row) : null;
  }

  async ensureProfile(userId: string, email: string, displayName?: string): Promise<UserProfile> {
    const existing = await this.getProfile(userId);
    if (existing) return existing;
    const db = await getSqliteDb();
    const now = nowIso();
    db.prepare(
      `INSERT OR IGNORE INTO profiles (
        user_id, email, display_name, timezone, wake_time, sleep_time,
        daily_routine, custom_categories, ai_enabled, share_journal_with_ai,
        onboarding_completed, onboarding_skipped_sections, created_at, updated_at
      ) VALUES (?, ?, ?, 'UTC', '08:00', '23:00', '', ?, 1, 0, 0, '[]', ?, ?)`
    ).run(
      userId,
      email,
      displayName || email.split("@")[0] || "Friend",
      JSON.stringify(DEFAULT_CATEGORIES),
      now,
      now
    );
    const created = await this.getProfile(userId);
    if (!created) throw new Error("Failed to ensure profile");
    return created;
  }

  async updateProfile(userId: string, patch: Partial<UserProfile>): Promise<UserProfile> {
    const db = await getSqliteDb();
    const current = await this.getProfile(userId);
    if (!current) throw new Error("Profile not found");

    const updated: UserProfile = {
      ...current,
      ...stripUndefined(patch),
      updatedAt: nowIso(),
    };

    db.prepare(
      `UPDATE profiles SET
        display_name = ?,
        timezone = ?,
        wake_time = ?,
        sleep_time = ?,
        daily_routine = ?,
        custom_categories = ?,
        ai_enabled = ?,
        share_journal_with_ai = ?,
        onboarding_completed = ?,
        onboarding_skipped_sections = ?,
        updated_at = ?
      WHERE user_id = ?`
    ).run(
      updated.displayName,
      updated.timezone,
      updated.wakeTime,
      updated.sleepTime,
      updated.dailyRoutine,
      JSON.stringify(updated.customCategories),
      updated.aiEnabled ? 1 : 0,
      updated.shareJournalWithAi ? 1 : 0,
      updated.onboardingCompleted ? 1 : 0,
      JSON.stringify(updated.onboardingSkippedSections),
      updated.updatedAt,
      userId
    );

    return updated;
  }

  async getNotificationPreferences(userId: string): Promise<NotificationPreferences> {
    const db = await getSqliteDb();
    let row = db
      .prepare("SELECT * FROM notification_preferences WHERE user_id = ?")
      .get(userId);
    if (!row) {
      const now = nowIso();
      db.prepare(
        `INSERT INTO notification_preferences (
          user_id, in_app_enabled, browser_enabled, email_reminders_enabled,
          ai_emails_enabled, voice_messages_enabled, automated_calls_enabled,
          morning_checkin_enabled, evening_checkin_enabled, weekly_summary_enabled,
          pause_all_reminders, frequency, quiet_hours_start, quiet_hours_end,
          voice_id, phone_number, daily_call_limit, weekly_call_limit, updated_at
        ) VALUES (?, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 'gentle', '22:00', '08:00', 'nova', '', 1, 3, ?)`
      ).run(userId, now);
      row = db
        .prepare("SELECT * FROM notification_preferences WHERE user_id = ?")
        .get(userId);
    }
    return mapNotificationPrefs(row!);
  }

  async updateNotificationPreferences(
    userId: string,
    patch: Partial<NotificationPreferences>
  ): Promise<NotificationPreferences> {
    const db = await getSqliteDb();
    const current = await this.getNotificationPreferences(userId);
    const updated: NotificationPreferences = {
      ...current,
      ...stripUndefined(patch),
      updatedAt: nowIso(),
    };

    db.prepare(
      `UPDATE notification_preferences SET
        in_app_enabled = ?,
        browser_enabled = ?,
        email_reminders_enabled = ?,
        ai_emails_enabled = ?,
        voice_messages_enabled = ?,
        automated_calls_enabled = ?,
        morning_checkin_enabled = ?,
        evening_checkin_enabled = ?,
        weekly_summary_enabled = ?,
        pause_all_reminders = ?,
        frequency = ?,
        quiet_hours_start = ?,
        quiet_hours_end = ?,
        voice_id = ?,
        phone_number = ?,
        daily_call_limit = ?,
        weekly_call_limit = ?,
        updated_at = ?
      WHERE user_id = ?`
    ).run(
      updated.inAppEnabled ? 1 : 0,
      updated.browserEnabled ? 1 : 0,
      updated.emailRemindersEnabled ? 1 : 0,
      updated.aiEmailsEnabled ? 1 : 0,
      updated.voiceMessagesEnabled ? 1 : 0,
      updated.automatedCallsEnabled ? 1 : 0,
      updated.morningCheckinEnabled ? 1 : 0,
      updated.eveningCheckinEnabled ? 1 : 0,
      updated.weeklySummaryEnabled ? 1 : 0,
      updated.pauseAllReminders ? 1 : 0,
      updated.frequency,
      updated.quietHoursStart,
      updated.quietHoursEnd,
      updated.voiceId,
      updated.phoneNumber,
      updated.dailyCallLimit,
      updated.weeklyCallLimit,
      updated.updatedAt,
      userId
    );
    return updated;
  }

  async addConsentLog(
    userId: string,
    entry: Omit<ConsentLog, "id" | "userId" | "createdAt">
  ): Promise<ConsentLog> {
    const db = await getSqliteDb();
    const log: ConsentLog = {
      id: crypto.randomUUID(),
      userId,
      channel: entry.channel,
      granted: entry.granted,
      explanationShown: entry.explanationShown,
      createdAt: nowIso(),
    };
    db.prepare(
      "INSERT INTO consent_logs (id, user_id, channel, granted, explanation_shown, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(log.id, log.userId, log.channel, log.granted ? 1 : 0, log.explanationShown, log.createdAt);
    return log;
  }

  async getConsentLogs(userId: string): Promise<ConsentLog[]> {
    const db = await getSqliteDb();
    const rows = db
      .prepare("SELECT * FROM consent_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 100")
      .all(userId);
    return rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      channel: r.channel as ConsentLog["channel"],
      granted: Boolean(r.granted),
      explanationShown: String(r.explanation_shown),
      createdAt: String(r.created_at),
    }));
  }

  async listHabits(userId: string): Promise<Habit[]> {
    const db = await getSqliteDb();
    const rows = db
      .prepare("SELECT * FROM habits WHERE user_id = ? ORDER BY sort_order ASC, scheduled_time ASC")
      .all(userId);
    return rows.map(mapHabit);
  }

  async createHabit(
    userId: string,
    input: Omit<Habit, "id" | "userId" | "sortOrder" | "isActive" | "createdAt" | "updatedAt">
  ): Promise<Habit> {
    const db = await getSqliteDb();
    const maxOrder = db
      .prepare("SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM habits WHERE user_id = ?")
      .get(userId) as { max_order: number } | undefined;
    const now = nowIso();
    const habit: Habit = {
      id: crypto.randomUUID(),
      userId,
      ...input,
      sortOrder: (maxOrder?.max_order ?? -1) + 1,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    db.prepare(
      `INSERT INTO habits (
        id, user_id, name, description, category, scheduled_time,
        estimated_duration_min, priority, recurrence, custom_days, notes,
        sort_order, reminder_enabled, reminder_minutes_before, is_active,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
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
      habit.reminderEnabled ? 1 : 0,
      habit.reminderMinutesBefore,
      1,
      habit.createdAt,
      habit.updatedAt
    );
    return habit;
  }

  async updateHabit(userId: string, habitId: string, patch: Partial<Habit>): Promise<Habit | null> {
    const db = await getSqliteDb();
    const row = db
      .prepare("SELECT * FROM habits WHERE id = ? AND user_id = ?")
      .get(habitId, userId);
    if (!row) return null;
    const current = mapHabit(row);
    const updated: Habit = { ...current, ...stripUndefined(patch), updatedAt: nowIso() };
    db.prepare(
      `UPDATE habits SET
        name = ?, description = ?, category = ?, scheduled_time = ?,
        estimated_duration_min = ?, priority = ?, recurrence = ?, custom_days = ?,
        notes = ?, sort_order = ?, reminder_enabled = ?, reminder_minutes_before = ?,
        is_active = ?, updated_at = ?
      WHERE id = ? AND user_id = ?`
    ).run(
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
      updated.reminderEnabled ? 1 : 0,
      updated.reminderMinutesBefore,
      updated.isActive ? 1 : 0,
      updated.updatedAt,
      habitId,
      userId
    );
    return updated;
  }

  async deleteHabit(userId: string, habitId: string): Promise<boolean> {
    const db = await getSqliteDb();
    const res = db
      .prepare("DELETE FROM habits WHERE id = ? AND user_id = ?")
      .run(habitId, userId);
    return res.changes > 0;
  }

  async reorderHabits(userId: string, orderedIds: string[]): Promise<void> {
    const db = await getSqliteDb();
    const stmt = db.prepare("UPDATE habits SET sort_order = ?, updated_at = ? WHERE id = ? AND user_id = ?");
    const now = nowIso();
    const tx = db.transaction(() => {
      orderedIds.forEach((id, idx) => stmt.run(idx, now, id, userId));
    });
    tx();
  }

  async listHabitLogs(userId: string, startDate?: string, endDate?: string): Promise<HabitLog[]> {
    const db = await getSqliteDb();
    let sql = "SELECT * FROM habit_logs WHERE user_id = ?";
    const params: unknown[] = [userId];
    if (startDate) {
      sql += " AND log_date >= ?";
      params.push(startDate);
    }
    if (endDate) {
      sql += " AND log_date <= ?";
      params.push(endDate);
    }
    sql += " ORDER BY log_date DESC";
    const rows = db.prepare(sql).all(...params);
    return rows.map(mapHabitLog);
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
    const db = await getSqliteDb();
    const habit = db
      .prepare("SELECT id FROM habits WHERE id = ? AND user_id = ?")
      .get(input.habitId, userId);
    if (!habit) throw new Error("Habit not found");

    const now = nowIso();
    const completedAt = input.status === "completed" ? now : null;
    const existing = db
      .prepare("SELECT * FROM habit_logs WHERE habit_id = ? AND log_date = ? AND user_id = ?")
      .get(input.habitId, input.logDate, userId);

    if (existing) {
      db.prepare(
        `UPDATE habit_logs SET status = ?, rescheduled_to = ?, notes = ?, completed_at = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`
      ).run(
        input.status,
        input.rescheduledTo ?? null,
        input.notes ?? String(existing.notes || ""),
        completedAt,
        now,
        existing.id,
        userId
      );
      const updated = db
        .prepare("SELECT * FROM habit_logs WHERE id = ?")
        .get(existing.id);
      return mapHabitLog(updated!);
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
    db.prepare(
      `INSERT INTO habit_logs (id, user_id, habit_id, log_date, status, rescheduled_to, notes, completed_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      log.id,
      log.userId,
      log.habitId,
      log.logDate,
      log.status,
      log.rescheduledTo,
      log.notes,
      log.completedAt,
      log.updatedAt
    );
    return log;
  }

  async listScheduleBlocks(
    userId: string,
    startDate?: string,
    endDate?: string
  ): Promise<ScheduleBlock[]> {
    const db = await getSqliteDb();
    let sql = "SELECT * FROM schedule_blocks WHERE user_id = ?";
    const params: unknown[] = [userId];
    if (startDate && endDate) {
      sql += " AND (block_date BETWEEN ? AND ? OR recurrence != 'once')";
      params.push(startDate, endDate);
    } else if (startDate) {
      sql += " AND (block_date >= ? OR recurrence != 'once')";
      params.push(startDate);
    }
    sql += " ORDER BY start_time ASC, sort_order ASC";
    const rows = db.prepare(sql).all(...params);
    return rows.map(mapScheduleBlock);
  }

  async createScheduleBlock(
    userId: string,
    input: Omit<ScheduleBlock, "id" | "userId" | "sortOrder" | "createdAt" | "updatedAt">
  ): Promise<ScheduleBlock> {
    const db = await getSqliteDb();
    const maxOrder = db
      .prepare("SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM schedule_blocks WHERE user_id = ?")
      .get(userId) as { max_order: number } | undefined;
    const now = nowIso();
    const block: ScheduleBlock = {
      id: crypto.randomUUID(),
      userId,
      ...input,
      sortOrder: (maxOrder?.max_order ?? -1) + 1,
      createdAt: now,
      updatedAt: now,
    };
    db.prepare(
      `INSERT INTO schedule_blocks (
        id, user_id, title, description, block_date, start_time, duration_min,
        block_type, habit_id, recurrence, weekday_mask, status, sort_order,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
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
      block.updatedAt
    );
    return block;
  }

  async updateScheduleBlock(
    userId: string,
    blockId: string,
    patch: Partial<ScheduleBlock>
  ): Promise<ScheduleBlock | null> {
    const db = await getSqliteDb();
    const row = db
      .prepare("SELECT * FROM schedule_blocks WHERE id = ? AND user_id = ?")
      .get(blockId, userId);
    if (!row) return null;
    const current = mapScheduleBlock(row);
    const updated: ScheduleBlock = { ...current, ...stripUndefined(patch), updatedAt: nowIso() };
    db.prepare(
      `UPDATE schedule_blocks SET
        title = ?, description = ?, block_date = ?, start_time = ?, duration_min = ?,
        block_type = ?, habit_id = ?, recurrence = ?, weekday_mask = ?, status = ?,
        sort_order = ?, updated_at = ?
      WHERE id = ? AND user_id = ?`
    ).run(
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
      userId
    );
    return updated;
  }

  async deleteScheduleBlock(userId: string, blockId: string): Promise<boolean> {
    const db = await getSqliteDb();
    const res = db
      .prepare("DELETE FROM schedule_blocks WHERE id = ? AND user_id = ?")
      .run(blockId, userId);
    return res.changes > 0;
  }

  async reorderScheduleBlocks(userId: string, orderedIds: string[]): Promise<void> {
    const db = await getSqliteDb();
    const stmt = db.prepare(
      "UPDATE schedule_blocks SET sort_order = ?, updated_at = ? WHERE id = ? AND user_id = ?"
    );
    const now = nowIso();
    const tx = db.transaction(() => {
      orderedIds.forEach((id, idx) => stmt.run(idx, now, id, userId));
    });
    tx();
  }

  async listAiMessages(userId: string, limit = 50): Promise<AiMessage[]> {
    const db = await getSqliteDb();
    const rows = db
      .prepare("SELECT * FROM ai_messages WHERE user_id = ? ORDER BY created_at DESC LIMIT ?")
      .all(userId, limit);
    return rows.reverse().map(mapAiMessage);
  }

  async addAiMessage(
    userId: string,
    input: Omit<AiMessage, "id" | "userId" | "createdAt">
  ): Promise<AiMessage> {
    const db = await getSqliteDb();
    const msg: AiMessage = {
      id: crypto.randomUUID(),
      userId,
      role: input.role,
      content: input.content,
      metadata: input.metadata ?? {},
      createdAt: nowIso(),
    };
    db.prepare(
      "INSERT INTO ai_messages (id, user_id, role, content, metadata, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(msg.id, msg.userId, msg.role, msg.content, JSON.stringify(msg.metadata), msg.createdAt);
    return msg;
  }

  async clearAiMessages(userId: string): Promise<void> {
    const db = await getSqliteDb();
    db.prepare("DELETE FROM ai_messages WHERE user_id = ?").run(userId);
  }

  async listJournalEntries(userId: string): Promise<JournalEntry[]> {
    const db = await getSqliteDb();
    const rows = db
      .prepare("SELECT * FROM journal_entries WHERE user_id = ? ORDER BY entry_date DESC")
      .all(userId);
    return rows.map(mapJournalEntry);
  }

  async getJournalEntryByDate(userId: string, entryDate: string): Promise<JournalEntry | null> {
    const db = await getSqliteDb();
    const row = db
      .prepare("SELECT * FROM journal_entries WHERE user_id = ? AND entry_date = ?")
      .get(userId, entryDate);
    return row ? mapJournalEntry(row) : null;
  }

  async upsertJournalEntry(
    userId: string,
    input: Omit<JournalEntry, "id" | "userId" | "createdAt" | "updatedAt">
  ): Promise<JournalEntry> {
    const db = await getSqliteDb();
    const now = nowIso();
    const existing = await this.getJournalEntryByDate(userId, input.entryDate);
    if (existing) {
      db.prepare(
        `UPDATE journal_entries SET
          how_was_today = ?, went_well = ?, distracted_me = ?,
          starting_difficult = ?, tomorrow_easier = ?, free_text = ?, updated_at = ?
        WHERE id = ? AND user_id = ?`
      ).run(
        input.howWasToday,
        input.wentWell,
        input.distractedMe,
        input.startingDifficult,
        input.tomorrowEasier,
        input.freeText,
        now,
        existing.id,
        userId
      );
      return {
        ...existing,
        ...input,
        updatedAt: now,
      };
    }

    const entry: JournalEntry = {
      id: crypto.randomUUID(),
      userId,
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    db.prepare(
      `INSERT INTO journal_entries (
        id, user_id, entry_date, how_was_today, went_well, distracted_me,
        starting_difficult, tomorrow_easier, free_text, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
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
      entry.updatedAt
    );
    return entry;
  }

  async listPushSubscriptions(userId: string): Promise<PushSubscriptionRecord[]> {
    const db = await getSqliteDb();
    const rows = db
      .prepare("SELECT * FROM push_subscriptions WHERE user_id = ?")
      .all(userId);
    return rows.map((r) => ({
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
    const db = await getSqliteDb();
    const existing = db
      .prepare("SELECT * FROM push_subscriptions WHERE user_id = ? AND endpoint = ?")
      .get(userId, input.endpoint);
    const now = nowIso();
    if (existing) {
      db.prepare("UPDATE push_subscriptions SET p256dh = ?, auth = ?, user_agent = ? WHERE id = ?").run(
        input.p256dh,
        input.auth,
        input.userAgent,
        existing.id
      );
      return {
        id: String(existing.id),
        userId,
        ...input,
        createdAt: String(existing.created_at),
      };
    }
    const sub: PushSubscriptionRecord = {
      id: crypto.randomUUID(),
      userId,
      ...input,
      createdAt: now,
    };
    db.prepare(
      "INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, user_agent, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).run(sub.id, sub.userId, sub.endpoint, sub.p256dh, sub.auth, sub.userAgent, sub.createdAt);
    return sub;
  }

  async deletePushSubscription(userId: string, endpoint: string): Promise<void> {
    const db = await getSqliteDb();
    db.prepare("DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?").run(userId, endpoint);
  }

  async listNotificationLogs(userId: string, limit = 50): Promise<NotificationLog[]> {
    const db = await getSqliteDb();
    const rows = db
      .prepare("SELECT * FROM notification_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?")
      .all(userId, limit);
    return rows.map((r) => ({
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
    const db = await getSqliteDb();
    const log: NotificationLog = {
      id: crypto.randomUUID(),
      userId,
      ...input,
      createdAt: nowIso(),
    };
    db.prepare(
      `INSERT INTO notification_logs (
        id, user_id, channel, event_type, status, recipient, message_preview, error_message, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      log.id,
      log.userId,
      log.channel,
      log.eventType,
      log.status,
      log.recipient,
      log.messagePreview,
      log.errorMessage,
      log.createdAt
    );
    return log;
  }

  async countSentCallsSince(userId: string, isoTimestamp: string): Promise<number> {
    const db = await getSqliteDb();
    const row = db
      .prepare(
        "SELECT COUNT(*) AS cnt FROM notification_logs WHERE user_id = ? AND channel = 'automated_calls' AND status = 'sent' AND created_at >= ?"
      )
      .get(userId, isoTimestamp) as { cnt: number } | undefined;
    return Number(row?.cnt ?? 0);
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
    const db = await getSqliteDb();
    db.prepare("DELETE FROM local_users WHERE id = ?").run(userId);
  }
}
