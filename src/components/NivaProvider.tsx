"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  formatLocalDate,
  formatLocalTimeHHMM,
  isHabitScheduledOnDate,
  isWithinQuietHours,
  timeToMinutes,
} from "@/lib/date-utils";
import type {
  Habit,
  HabitLog,
  HabitStatus,
  IntegrationStatus,
  NotificationPreferences,
  ScheduleBlock,
  ScheduleStatus,
  UserProfile,
} from "@/lib/types";

interface InAppReminder {
  id: string;
  title: string;
  body: string;
  time: string;
}

interface NivaContextValue {
  loading: boolean;
  authenticated: boolean;
  profile: UserProfile | null;
  preferences: NotificationPreferences | null;
  integrations: IntegrationStatus | null;
  habits: Habit[];
  habitLogs: HabitLog[];
  scheduleBlocks: ScheduleBlock[];
  todayDate: string;
  activeReminder: InAppReminder | null;
  dismissReminder: () => void;
  refreshAll: () => Promise<void>;
  setHabitStatus: (
    habitId: string,
    logDate: string,
    status: HabitStatus,
    rescheduledTo?: string | null,
    notes?: string
  ) => Promise<void>;
  updateBlockStatus: (
    blockId: string,
    status: ScheduleStatus,
    patch?: Partial<ScheduleBlock>
  ) => Promise<void>;
  togglePauseAll: (paused: boolean) => Promise<void>;
}

const NivaContext = createContext<NivaContextValue | null>(null);

export function NivaProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [integrations, setIntegrations] = useState<IntegrationStatus | null>(null);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [habitLogs, setHabitLogs] = useState<HabitLog[]>([]);
  const [scheduleBlocks, setScheduleBlocks] = useState<ScheduleBlock[]>([]);
  const [activeReminder, setActiveReminder] = useState<InAppReminder | null>(null);
  const notifiedKeysRef = useRef<Set<string>>(new Set());

  const todayDate = useMemo(
    () => formatLocalDate(new Date(), profile?.timezone),
    [profile?.timezone]
  );

  const refreshAll = useCallback(async () => {
    try {
      const sessionRes = await fetch("/api/auth/session", { cache: "no-store" });
      const sessionData = await sessionRes.json();
      setIntegrations(sessionData.integrations ?? null);

      if (!sessionData.authenticated) {
        setAuthenticated(false);
        setProfile(null);
        setPreferences(null);
        setHabits([]);
        setHabitLogs([]);
        setScheduleBlocks([]);
        return;
      }

      setAuthenticated(true);
      setProfile(sessionData.profile ?? null);
      setPreferences(sessionData.preferences ?? null);

      const [habitsRes, scheduleRes] = await Promise.all([
        fetch("/api/habits", { cache: "no-store" }),
        fetch("/api/schedule", { cache: "no-store" }),
      ]);

      if (habitsRes.ok) {
        const hData = await habitsRes.json();
        setHabits(hData.habits ?? []);
        setHabitLogs(hData.logs ?? []);
      }
      if (scheduleRes.ok) {
        const sData = await scheduleRes.json();
        setScheduleBlocks(sData.blocks ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Time-aware client notification checker (strictly honors pauseAll, opt-in, quiet hours)
  useEffect(() => {
    if (!authenticated || !profile || !preferences) return;
    if (preferences.pauseAllReminders) {
      setActiveReminder(null);
      return;
    }

    const checkUpcoming = () => {
      if (preferences.pauseAllReminders) return;
      const now = new Date();
      const nowHHMM = formatLocalTimeHHMM(now, profile.timezone);
      if (isWithinQuietHours(nowHHMM, preferences.quietHoursStart, preferences.quietHoursEnd)) {
        return;
      }

      const nowMin = timeToMinutes(nowHHMM);
      const today = formatLocalDate(now, profile.timezone);

      for (const habit of habits) {
        if (!habit.reminderEnabled || !isHabitScheduledOnDate(habit, today)) continue;
        const alreadyLogged = habitLogs.find(
          (l) => l.habitId === habit.id && l.logDate === today && l.status !== "pending"
        );
        if (alreadyLogged) continue;

        const diff = timeToMinutes(habit.scheduledTime) - nowMin;
        const key = `${today}:${habit.id}:${habit.scheduledTime}`;
        if (diff >= 0 && diff <= habit.reminderMinutesBefore && !notifiedKeysRef.current.has(key)) {
          notifiedKeysRef.current.add(key);
          const title = `Gentle nudge: ${habit.name}`;
          const body = `Planned around ${habit.scheduledTime} (${habit.estimatedDurationMin} min). One tiny step when you're ready.`;

          if (preferences.inAppEnabled) {
            setActiveReminder({ id: key, title, body, time: habit.scheduledTime });
          }

          if (
            preferences.browserEnabled &&
            typeof window !== "undefined" &&
            "Notification" in window &&
            Notification.permission === "granted"
          ) {
            try {
              new Notification(title, { body, tag: key });
            } catch {
              // Some browsers require service worker showNotification
            }
          }
          break;
        }
      }
    };

    checkUpcoming();
    const timer = window.setInterval(checkUpcoming, 60_000);
    return () => window.clearInterval(timer);
  }, [authenticated, profile, preferences, habits, habitLogs]);

  const setHabitStatus = useCallback(
    async (
      habitId: string,
      logDate: string,
      status: HabitStatus,
      rescheduledTo: string | null = null,
      notes?: string
    ) => {
      const res = await fetch("/api/habit-logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ habitId, logDate, status, rescheduledTo, notes }),
      });
      if (res.ok) {
        const { log } = (await res.json()) as { log: HabitLog };
        setHabitLogs((prev) => {
          const idx = prev.findIndex((l) => l.habitId === habitId && l.logDate === logDate);
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = log;
            return copy;
          }
          return [log, ...prev];
        });
      }
    },
    []
  );

  const updateBlockStatus = useCallback(
    async (blockId: string, status: ScheduleStatus, patch?: Partial<ScheduleBlock>) => {
      const res = await fetch(`/api/schedule/${blockId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, ...patch }),
      });
      if (res.ok) {
        const { block } = (await res.json()) as { block: ScheduleBlock };
        setScheduleBlocks((prev) => prev.map((b) => (b.id === blockId ? block : b)));
      }
    },
    []
  );

  const togglePauseAll = useCallback(async (paused: boolean) => {
    const res = await fetch("/api/notifications/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pauseAllReminders: paused }),
    });
    if (res.ok) {
      const { preferences: updated } = await res.json();
      setPreferences(updated);
      if (paused) setActiveReminder(null);
    }
  }, []);

  const dismissReminder = useCallback(() => setActiveReminder(null), []);

  const value: NivaContextValue = {
    loading,
    authenticated,
    profile,
    preferences,
    integrations,
    habits,
    habitLogs,
    scheduleBlocks,
    todayDate,
    activeReminder,
    dismissReminder,
    refreshAll,
    setHabitStatus,
    updateBlockStatus,
    togglePauseAll,
  };

  return <NivaContext.Provider value={value}>{children}</NivaContext.Provider>;
}

export function useNiva() {
  const ctx = useContext(NivaContext);
  if (!ctx) throw new Error("useNiva must be used inside NivaProvider");
  return ctx;
}
