"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Bell,
  Check,
  ChevronDown,
  Clock,
  Plus,
  Sparkles,
  Target,
  ArrowRight,
  RotateCcw,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ModalDialog } from "@/components/ModalDialog";
import { NivaMascot } from "@/components/NivaBrand";
import { useNiva } from "@/components/NivaProvider";
import {
  formatLocalTimeHHMM,
  formatReadableTime,
  getTimeAwarenessState,
  getTimeGreeting,
  isHabitScheduledOnDate,
  isScheduleBlockOnDate,
} from "@/lib/date-utils";

export default function HomeDashboardPage() {
  const {
    profile,
    preferences,
    habits,
    habitLogs,
    scheduleBlocks,
    todayDate,
    setHabitStatus,
    updateBlockStatus,
    refreshAll,
  } = useNiva();

  const [now, setNow] = useState(() => new Date());
  const [showAllHabits, setShowAllHabits] = useState(false);
  const [showAllTasks, setShowAllTasks] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickTitle, setQuickTitle] = useState("");
  const [quickTime, setQuickTime] = useState("10:00");
  const [quickDuration, setQuickDuration] = useState(20);
  const [quickType, setQuickType] = useState<"task" | "break">("task");
  const [savingTask, setSavingTask] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const nowHHMM = useMemo(
    () => formatLocalTimeHHMM(now, profile?.timezone),
    [now, profile?.timezone]
  );

  const greeting = useMemo(
    () => getTimeGreeting(now, profile?.timezone),
    [now, profile?.timezone]
  );

  const formattedDate = useMemo(() => {
    try {
      return new Intl.DateTimeFormat("en-US", {
        timeZone: profile?.timezone || undefined,
        weekday: "long",
        month: "long",
        day: "numeric",
      }).format(now);
    } catch {
      return todayDate;
    }
  }, [now, profile?.timezone, todayDate]);

  const todaysHabits = useMemo(() => {
    return habits
      .filter((h) => isHabitScheduledOnDate(h, todayDate))
      .map((h) => {
        const log = habitLogs.find((l) => l.habitId === h.id && l.logDate === todayDate) || null;
        return { ...h, todayStatus: log?.status ?? "pending", todayLog: log };
      });
  }, [habits, habitLogs, todayDate]);

  const todaysBlocks = useMemo(
    () =>
      scheduleBlocks
        .filter((b) => isScheduleBlockOnDate(b, todayDate))
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [scheduleBlocks, todayDate]
  );

  const totalCount = todaysHabits.length + todaysBlocks.length;
  const completedCount =
    todaysHabits.filter((h) => h.todayStatus === "completed").length +
    todaysBlocks.filter((b) => b.status === "completed").length;
  const completionPct = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);

  const nextActivity = useMemo(() => {
    const pendingItems = [
      ...todaysBlocks
        .filter((b) => b.status === "pending" || b.status === "in_progress" || b.status === "rescheduled")
        .map((b) => ({
          id: b.id,
          kind: "block" as const,
          title: b.title,
          time: b.startTime,
          duration: b.durationMin,
          status: b.status,
          state: getTimeAwarenessState(b.startTime, b.durationMin, b.status, todayDate, todayDate, nowHHMM),
        })),
      ...todaysHabits
        .filter((h) => h.todayStatus === "pending" || h.todayStatus === "rescheduled")
        .map((h) => ({
          id: h.id,
          kind: "habit" as const,
          title: h.name,
          time: h.scheduledTime,
          duration: h.estimatedDurationMin,
          status: h.todayStatus,
          state: getTimeAwarenessState(
            h.scheduledTime,
            h.estimatedDurationMin,
            h.todayStatus,
            todayDate,
            todayDate,
            nowHHMM
          ),
        })),
    ].sort((a, b) => a.time.localeCompare(b.time));

    return (
      pendingItems.find((i) => i.state === "now") ||
      pendingItems.find((i) => i.state === "upcoming") ||
      pendingItems[0] ||
      null
    );
  }, [todaysBlocks, todaysHabits, todayDate, nowHHMM]);

  const importantTasks = useMemo(() => {
    return todaysBlocks.filter((b) => b.status !== "completed" && b.status !== "skipped");
  }, [todaysBlocks]);

  const upcomingReminders = useMemo(() => {
    if (preferences?.pauseAllReminders) return [];
    return todaysHabits.filter(
      (h) => h.reminderEnabled && h.todayStatus === "pending" && h.scheduledTime >= nowHHMM
    );
  }, [todaysHabits, preferences?.pauseAllReminders, nowHHMM]);

  const visibleHabits = showAllHabits ? todaysHabits : todaysHabits.slice(0, 4);
  const visibleTasks = showAllTasks ? importantTasks : importantTasks.slice(0, 3);

  async function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    setSavingTask(true);
    try {
      const res = await fetch("/api/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: quickTitle.trim(),
          blockDate: todayDate,
          startTime: quickTime,
          durationMin: quickDuration,
          blockType: quickType,
          recurrence: "once",
        }),
      });
      if (res.ok) {
        setQuickTitle("");
        setQuickAddOpen(false);
        await refreshAll();
      }
    } finally {
      setSavingTask(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Top Greeting & Progress Header */}
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="niva-card p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6"
        >
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[#858585]">
              <span>{formattedDate}</span>
              <span>•</span>
              <span>{formatReadableTime(nowHHMM)}</span>
            </div>
            <h1 className="font-editorial text-2xl sm:text-3xl font-medium text-[#343434]">
              {greeting}, {profile?.displayName || "Friend"}! Let&apos;s make today a little easier.
            </h1>
            <p className="text-sm text-[#858585]">
              {totalCount === 0
                ? "Your day is open. Add one gentle step whenever you feel ready."
                : `${completedCount} of ${totalCount} planned items completed today — one little step at a time.`}
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setQuickAddOpen(true)}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#D9A6AA] hover:bg-[#cc959a] px-4 py-2.5 text-sm font-semibold text-[#343434] transition cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Quick-add task
              </button>
              <Link
                href="/focus"
                className="inline-flex items-center gap-2 rounded-2xl border border-[#E8D8CC] bg-[#F5E9E7]/70 hover:bg-[#ECC5C6]/35 px-4 py-2.5 text-sm font-medium text-[#343434] transition"
              >
                <Target className="h-4 w-4" />
                5-minute start
              </Link>
            </div>
          </div>

          {/* Daily Progress Indicator */}
          <div className="flex items-center gap-4 rounded-3xl bg-[#F5E9E7]/75 border border-[#E8D8CC] p-4 sm:p-5 shrink-0">
            <div className="relative h-20 w-20 flex items-center justify-center">
              <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
                <circle
                  cx="40"
                  cy="40"
                  r="33"
                  fill="none"
                  stroke="#E8D8CC"
                  strokeWidth="8"
                />
                <circle
                  cx="40"
                  cy="40"
                  r="33"
                  fill="none"
                  stroke="#A8B8A0"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 33}
                  strokeDashoffset={2 * Math.PI * 33 * (1 - completionPct / 100)}
                  className="transition-all duration-500"
                />
              </svg>
              <span className="absolute text-base font-semibold text-[#343434]">
                {completionPct}%
              </span>
            </div>
            <div>
              <p className="text-xs font-medium text-[#858585]">Today&apos;s progress</p>
              <p className="text-sm font-semibold text-[#343434] mt-0.5">
                {completedCount} / {totalCount} done
              </p>
              <Link
                href="/today"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#D9A6AA] hover:text-[#343434] mt-1"
              >
                Open today&apos;s plan <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </motion.section>

        {/* Main 2-column grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 columns: Next activity + Habits + Tasks */}
          <div className="lg:col-span-2 space-y-6">
            {/* Next Scheduled Activity */}
            <section className="niva-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-editorial text-xl font-medium text-[#343434]">
                  Next scheduled activity
                </h2>
                <Link href="/schedule" className="text-xs font-medium text-[#858585] hover:text-[#343434]">
                  Edit schedule
                </Link>
              </div>

              {nextActivity ? (
                <div className="rounded-2xl bg-[#F5E9E7]/70 border border-[#E8D8CC] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-[#343434] border border-[#E8D8CC]">
                        <Clock className="h-3 w-3" /> {formatReadableTime(nextActivity.time)}
                      </span>
                      <span className="text-xs text-[#858585]">{nextActivity.duration} min</span>
                      {nextActivity.state === "overdue" && (
                        <span className="rounded-full bg-[#ECC5C6]/70 px-2.5 py-0.5 text-[11px] font-medium text-[#343434]">
                          Still open
                        </span>
                      )}
                    </div>
                    <p className="text-base font-semibold text-[#343434]">{nextActivity.title}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href={`/focus?title=${encodeURIComponent(nextActivity.title)}&duration=${nextActivity.duration}`}
                      className="rounded-xl bg-[#A8B8A0] hover:bg-[#97a88f] px-3.5 py-2 text-xs font-semibold text-[#343434] transition"
                    >
                      Start now
                    </Link>
                    <button
                      type="button"
                      onClick={() =>
                        nextActivity.kind === "habit"
                          ? setHabitStatus(nextActivity.id, todayDate, "completed")
                          : updateBlockStatus(nextActivity.id, "completed")
                      }
                      className="rounded-xl bg-white border border-[#E8D8CC] hover:bg-[#ECC5C6]/35 px-3 py-2 text-xs font-medium text-[#343434] transition cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl bg-[#F5E9E7]/50 border border-dashed border-[#E8D8CC] p-5 text-sm text-[#858585]">
                  Nothing pending right now. Enjoy the breathing room, or add a small task when ready.
                </div>
              )}
            </section>

            {/* Daily Habit Checklist (progressive disclosure) */}
            <section className="niva-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-editorial text-xl font-medium text-[#343434]">
                    Daily habit checklist
                  </h2>
                  <p className="text-xs text-[#858585]">
                    Tap to check off, or reschedule gently if today shifted.
                  </p>
                </div>
                <Link href="/habits" className="text-xs font-medium text-[#858585] hover:text-[#343434]">
                  Manage habits
                </Link>
              </div>

              {todaysHabits.length === 0 ? (
                <div className="rounded-2xl bg-[#F5E9E7]/50 border border-dashed border-[#E8D8CC] p-5 text-sm text-[#858585]">
                  No habits scheduled for today yet.{" "}
                  <Link href="/habits" className="underline text-[#343434]">
                    Add your first gentle habit
                  </Link>
                  .
                </div>
              ) : (
                <div className="space-y-2.5">
                  {visibleHabits.map((h) => {
                    const done = h.todayStatus === "completed";
                    return (
                      <div
                        key={h.id}
                        className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                          done
                            ? "border-[#A8B8A0]/60 bg-[#A8B8A0]/15"
                            : "border-[#E8D8CC] bg-white hover:bg-[#F5E9E7]/35"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setHabitStatus(h.id, todayDate, done ? "pending" : "completed")
                          }
                          className="flex items-center gap-3 text-left flex-1 cursor-pointer"
                        >
                          <span
                            className={`flex h-6 w-6 items-center justify-center rounded-full border transition shrink-0 ${
                              done
                                ? "border-[#A8B8A0] bg-[#A8B8A0] text-white"
                                : "border-[#D9A6AA] bg-white"
                            }`}
                          >
                            {done && <Check className="h-3.5 w-3.5" />}
                          </span>
                          <div>
                            <p
                              className={`text-sm font-medium ${
                                done ? "line-through text-[#858585]" : "text-[#343434]"
                              }`}
                            >
                              {h.name}
                            </p>
                            <p className="text-xs text-[#858585]">
                              {h.category} • {formatReadableTime(h.scheduledTime)} •{" "}
                              {h.estimatedDurationMin} min
                            </p>
                          </div>
                        </button>

                        {!done && (
                          <button
                            type="button"
                            onClick={() => setHabitStatus(h.id, todayDate, "rescheduled", "Later today")}
                            title="Move gently to later"
                            className="rounded-xl px-2.5 py-1.5 text-xs text-[#858585] hover:bg-[#F5E9E7] hover:text-[#343434] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="h-3.5 w-3.5" /> Later
                          </button>
                        )}
                      </div>
                    );
                  })}

                  {todaysHabits.length > 4 && (
                    <button
                      type="button"
                      onClick={() => setShowAllHabits((v) => !v)}
                      className="w-full rounded-xl py-2 text-xs font-medium text-[#858585] hover:bg-[#F5E9E7] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition ${showAllHabits ? "rotate-180" : ""}`}
                      />
                      {showAllHabits
                        ? "Show fewer habits"
                        : `Show ${todaysHabits.length - 4} more habits`}
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* Important Tasks (progressive disclosure) */}
            <section className="niva-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-editorial text-xl font-medium text-[#343434]">
                  Important tasks
                </h2>
                <button
                  type="button"
                  onClick={() => setQuickAddOpen(true)}
                  className="text-xs font-medium text-[#D9A6AA] hover:text-[#343434] cursor-pointer"
                >
                  + Add task
                </button>
              </div>

              {importantTasks.length === 0 ? (
                <p className="text-sm text-[#858585]">
                  No open schedule tasks right now. Use Quick-add whenever something comes to mind.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {visibleTasks.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#E8D8CC] p-3.5"
                    >
                      <div>
                        <p className="text-sm font-medium text-[#343434]">{b.title}</p>
                        <p className="text-xs text-[#858585]">
                          {formatReadableTime(b.startTime)} • {b.durationMin} min • {b.blockType}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/focus?title=${encodeURIComponent(b.title)}&duration=${b.durationMin}`}
                          className="rounded-xl bg-[#F5E9E7] px-3 py-1.5 text-xs font-medium text-[#343434] hover:bg-[#ECC5C6]/50"
                        >
                          Focus
                        </Link>
                        <button
                          type="button"
                          onClick={() => updateBlockStatus(b.id, "completed")}
                          className="rounded-xl bg-[#A8B8A0]/30 px-3 py-1.5 text-xs font-medium text-[#343434] hover:bg-[#A8B8A0]/50 cursor-pointer"
                        >
                          Complete
                        </button>
                      </div>
                    </div>
                  ))}
                  {importantTasks.length > 3 && (
                    <button
                      type="button"
                      onClick={() => setShowAllTasks((v) => !v)}
                      className="w-full rounded-xl py-2 text-xs font-medium text-[#858585] hover:bg-[#F5E9E7] cursor-pointer"
                    >
                      {showAllTasks
                        ? "Show top 3 tasks"
                        : `Show ${importantTasks.length - 3} more tasks`}
                    </button>
                  )}
                </div>
              )}
            </section>
          </div>

          {/* Right column: NIVA AI Companion Card + Upcoming Reminders */}
          <div className="space-y-6">
            <section className="niva-card p-6 space-y-4 bg-gradient-to-b from-white to-[#F5E9E7]/60">
              <div className="flex items-center gap-3">
                <NivaMascot size={46} mood="calm" />
                <div>
                  <h2 className="font-editorial text-lg font-medium text-[#343434]">
                    NIVA Companion
                  </h2>
                  <p className="text-xs text-[#858585]">Gentle accountability</p>
                </div>
              </div>

              <div className="rounded-2xl bg-white border border-[#E8D8CC] p-4 text-sm text-[#343434] leading-relaxed">
                {!profile?.aiEnabled
                  ? "NIVA AI is currently turned off in your Settings. You stay in complete control."
                  : totalCount === 0
                    ? `"Let's keep today light, ${profile?.displayName}. Pick just one small thing that would feel good to finish."`
                    : nextActivity
                      ? `"You have ${totalCount - completedCount} open item(s) left today. Let's not worry about all of them — would you like to try just 5 minutes on '${nextActivity.title}'?"`
                      : `"You've moved through everything you planned for today. Remember to rest without guilt."`}
              </div>

              <div className="flex flex-col gap-2">
                <Link
                  href="/companion"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#ECC5C6] hover:bg-[#D9A6AA] px-4 py-2.5 text-sm font-semibold text-[#343434] transition"
                >
                  <Sparkles className="h-4 w-4" /> Chat with NIVA AI
                </Link>
                <Link
                  href="/journal"
                  className="w-full inline-flex items-center justify-center rounded-2xl border border-[#E8D8CC] bg-white hover:bg-[#F5E9E7] px-4 py-2 text-xs font-medium text-[#343434] transition"
                >
                  Open private reflection journal
                </Link>
              </div>
            </section>

            <section className="niva-card p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-editorial text-lg font-medium text-[#343434] flex items-center gap-2">
                  <Bell className="h-4 w-4 text-[#D9A6AA]" />
                  Upcoming reminders
                </h2>
                <Link href="/notifications" className="text-xs text-[#858585] hover:text-[#343434]">
                  Controls
                </Link>
              </div>

              {preferences?.pauseAllReminders ? (
                <p className="text-xs text-[#858585]">
                  All reminders are paused. Resume anytime in Notifications.
                </p>
              ) : upcomingReminders.length === 0 ? (
                <p className="text-xs text-[#858585]">
                  No reminders queued for the rest of today. Enable custom reminders on any habit.
                </p>
              ) : (
                <ul className="space-y-2">
                  {upcomingReminders.slice(0, 4).map((h) => (
                    <li
                      key={h.id}
                      className="rounded-xl bg-[#F5E9E7]/60 px-3 py-2 text-xs flex items-center justify-between"
                    >
                      <span className="font-medium text-[#343434]">{h.name}</span>
                      <span className="text-[#858585]">{formatReadableTime(h.scheduledTime)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </div>

      {/* Quick-add task modal (<dialog>) */}
      <ModalDialog
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        title="Quick-add task"
        subtitle="Capture it gently so your brain doesn't have to hold onto it."
      >
        <form onSubmit={handleQuickAdd} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#343434] mb-1.5">
              What would you like to do?
            </label>
            <input
              type="text"
              autoFocus
              required
              className="niva-input"
              placeholder="e.g., Read 5 pages of biology notes"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#343434] mb-1.5">Time</label>
              <input
                type="time"
                className="niva-input"
                value={quickTime}
                onChange={(e) => setQuickTime(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#343434] mb-1.5">Minutes</label>
              <input
                type="number"
                min={5}
                max={240}
                className="niva-input"
                value={quickDuration}
                onChange={(e) => setQuickDuration(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#343434] mb-1.5">Type</label>
              <select
                className="niva-input"
                value={quickType}
                onChange={(e) => setQuickType(e.target.value as "task" | "break")}
              >
                <option value="task">Task</option>
                <option value="break">Break</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setQuickAddOpen(false)}
              className="rounded-2xl px-4 py-2 text-sm text-[#858585] hover:bg-[#F5E9E7] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingTask}
              className="rounded-2xl bg-[#D9A6AA] hover:bg-[#cc959a] px-5 py-2 text-sm font-semibold text-[#343434] cursor-pointer"
            >
              {savingTask ? "Adding..." : "Add to today"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </AppShell>
  );
}
