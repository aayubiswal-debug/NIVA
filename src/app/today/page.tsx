"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Check, Clock, Play, RotateCcw, SkipForward } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useNiva } from "@/components/NivaProvider";
import {
  formatLocalTimeHHMM,
  formatReadableTime,
  getTimeAwarenessState,
  isHabitScheduledOnDate,
  isScheduleBlockOnDate,
} from "@/lib/date-utils";

export default function TodayPlanPage() {
  const {
    profile,
    habits,
    habitLogs,
    scheduleBlocks,
    todayDate,
    setHabitStatus,
    updateBlockStatus,
  } = useNiva();

  const [rescheduleTarget, setRescheduleTarget] = useState<{
    kind: "habit" | "block";
    id: string;
    title: string;
    time: string;
  } | null>(null);
  const [newTime, setNewTime] = useState("14:00");

  const nowHHMM = formatLocalTimeHHMM(new Date(), profile?.timezone);

  const items = useMemo(() => {
    const habitItems = habits
      .filter((h) => isHabitScheduledOnDate(h, todayDate))
      .map((h) => {
        const log = habitLogs.find((l) => l.habitId === h.id && l.logDate === todayDate);
        const status = log?.status ?? "pending";
        const effectiveTime = log?.rescheduledTo && /^\d{2}:\d{2}$/.test(log.rescheduledTo)
          ? log.rescheduledTo
          : h.scheduledTime;
        return {
          kind: "habit" as const,
          id: h.id,
          title: h.name,
          subtitle: h.category,
          time: effectiveTime,
          duration: h.estimatedDurationMin,
          status,
          awareness: getTimeAwarenessState(
            effectiveTime,
            h.estimatedDurationMin,
            status,
            todayDate,
            todayDate,
            nowHHMM
          ),
        };
      });

    const blockItems = scheduleBlocks
      .filter((b) => isScheduleBlockOnDate(b, todayDate))
      .map((b) => ({
        kind: "block" as const,
        id: b.id,
        title: b.title,
        subtitle: b.blockType,
        time: b.startTime,
        duration: b.durationMin,
        status: b.status,
        awareness: getTimeAwarenessState(
          b.startTime,
          b.durationMin,
          b.status,
          todayDate,
          todayDate,
          nowHHMM
        ),
      }));

    return [...habitItems, ...blockItems].sort((a, b) => a.time.localeCompare(b.time));
  }, [habits, habitLogs, scheduleBlocks, todayDate, nowHHMM]);

  const overdueItems = items.filter((i) => i.awareness === "overdue");
  const activeOrUpcoming = items.filter((i) => i.awareness !== "overdue" && i.awareness !== "done");
  const completedOrSkipped = items.filter((i) => i.awareness === "done");

  async function submitReschedule(e: React.FormEvent) {
    e.preventDefault();
    if (!rescheduleTarget) return;
    if (rescheduleTarget.kind === "habit") {
      await setHabitStatus(rescheduleTarget.id, todayDate, "rescheduled", newTime);
    } else {
      await updateBlockStatus(rescheduleTarget.id, "rescheduled", { startTime: newTime });
    }
    setRescheduleTarget(null);
  }

  const renderCard = (item: (typeof items)[number]) => (
    <div
      key={`${item.kind}-${item.id}`}
      className={`niva-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
        item.awareness === "now" ? "ring-2 ring-[#D9A6AA]" : ""
      }`}
    >
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#F5E9E7] px-2.5 py-0.5 text-xs font-medium text-[#343434]">
            <Clock className="h-3 w-3" /> {formatReadableTime(item.time)}
          </span>
          <span className="text-xs text-[#858585]">{item.duration} min</span>
          <span className="rounded-full bg-[#E8D8CC]/60 px-2.5 py-0.5 text-[11px] capitalize text-[#343434]">
            {item.subtitle}
          </span>
          {item.awareness === "now" && (
            <span className="rounded-full bg-[#A8B8A0]/40 px-2.5 py-0.5 text-[11px] font-medium text-[#343434]">
              Happening now
            </span>
          )}
          {item.awareness === "overdue" && (
            <span className="rounded-full bg-[#ECC5C6]/70 px-2.5 py-0.5 text-[11px] font-medium text-[#343434]">
              Earlier today — still open
            </span>
          )}
          {item.status === "rescheduled" && (
            <span className="rounded-full bg-[#E8D8CC] px-2.5 py-0.5 text-[11px] text-[#343434]">
              Rescheduled
            </span>
          )}
        </div>
        <p
          className={`text-base font-semibold ${
            item.status === "completed" ? "line-through text-[#858585]" : "text-[#343434]"
          }`}
        >
          {item.title}
        </p>
      </div>

      {item.awareness !== "done" ? (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href={`/focus?title=${encodeURIComponent(item.title)}&duration=${item.duration}`}
            className="inline-flex items-center gap-1 rounded-xl bg-[#A8B8A0] hover:bg-[#97a88f] px-3 py-1.5 text-xs font-semibold text-[#343434]"
          >
            <Play className="h-3 w-3" /> Start now
          </Link>
          <button
            type="button"
            onClick={() => {
              setRescheduleTarget({
                kind: item.kind,
                id: item.id,
                title: item.title,
                time: item.time,
              });
              setNewTime(item.time);
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-[#E8D8CC] bg-white hover:bg-[#F5E9E7] px-3 py-1.5 text-xs font-medium text-[#343434] cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" /> Reschedule
          </button>
          <button
            type="button"
            onClick={() =>
              item.kind === "habit"
                ? setHabitStatus(item.id, todayDate, "skipped")
                : updateBlockStatus(item.id, "skipped")
            }
            className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs text-[#858585] hover:bg-[#F5E9E7] cursor-pointer"
          >
            <SkipForward className="h-3 w-3" /> Skip
          </button>
          <button
            type="button"
            onClick={() =>
              item.kind === "habit"
                ? setHabitStatus(item.id, todayDate, "completed")
                : updateBlockStatus(item.id, "completed")
            }
            className="inline-flex items-center gap-1 rounded-xl bg-[#ECC5C6]/70 hover:bg-[#D9A6AA] px-3 py-1.5 text-xs font-semibold text-[#343434] cursor-pointer"
          >
            <Check className="h-3 w-3" /> Mark completed
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() =>
            item.kind === "habit"
              ? setHabitStatus(item.id, todayDate, "pending")
              : updateBlockStatus(item.id, "pending")
          }
          className="text-xs text-[#858585] hover:text-[#343434] underline cursor-pointer"
        >
          Reopen ({item.status})
        </button>
      )}
    </div>
  );

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-editorial text-3xl font-medium text-[#343434]">Today&apos;s Plan</h1>
            <p className="text-sm text-[#858585] mt-1">
              Time-aware flow for {todayDate}. Nothing is ever auto-completed — you decide what fits.
            </p>
          </div>
          <Link
            href="/schedule"
            className="rounded-2xl bg-[#D9A6AA] hover:bg-[#cc959a] px-4 py-2 text-sm font-semibold text-[#343434]"
          >
            + Add time block
          </Link>
        </div>

        {overdueItems.length > 0 && (
          <section className="rounded-3xl bg-[#ECC5C6]/30 border border-[#D9A6AA]/60 p-5 space-y-3">
            <div>
              <h2 className="font-editorial text-lg font-medium text-[#343434]">
                Looks like {overdueItems.length === 1 ? "this activity" : "a few activities"} didn&apos;t happen earlier
              </h2>
              <p className="text-xs text-[#858585]">
                Would you like to start one now, move it to another time, or skip it gently?
              </p>
            </div>
            <div className="space-y-3">{overdueItems.map(renderCard)}</div>
          </section>
        )}

        <section className="space-y-3">
          <h2 className="font-editorial text-xl font-medium text-[#343434]">
            Up next &amp; active ({activeOrUpcoming.length})
          </h2>
          {activeOrUpcoming.length === 0 ? (
            <div className="niva-card p-6 text-sm text-[#858585]">
              Nothing else queued right now. Add a block in Schedule or rest for a bit.
            </div>
          ) : (
            activeOrUpcoming.map(renderCard)
          )}
        </section>

        {completedOrSkipped.length > 0 && (
          <details className="niva-soft-card p-5">
            <summary className="cursor-pointer text-sm font-medium text-[#343434]">
              Completed or gently skipped today ({completedOrSkipped.length})
            </summary>
            <div className="mt-4 space-y-3">{completedOrSkipped.map(renderCard)}</div>
          </details>
        )}
      </div>

      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 bg-[#343434]/30 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={submitReschedule}
            className="niva-card max-w-sm w-full p-6 space-y-4"
          >
            <h3 className="font-editorial text-xl font-medium text-[#343434]">
              Move &ldquo;{rescheduleTarget.title}&rdquo;
            </h3>
            <p className="text-xs text-[#858585]">
              Choose a gentler time today that feels more realistic.
            </p>
            <input
              type="time"
              required
              className="niva-input"
              value={newTime}
              onChange={(e) => setNewTime(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="rounded-xl px-4 py-2 text-xs text-[#858585] hover:bg-[#F5E9E7] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#D9A6AA] px-4 py-2 text-xs font-semibold text-[#343434] cursor-pointer"
              >
                Save new time
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
