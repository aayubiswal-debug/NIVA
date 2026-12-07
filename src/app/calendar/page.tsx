"use client";

import React, { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useNiva } from "@/components/NivaProvider";
import {
  addDays,
  formatReadableTime,
  getMonthDays,
  isHabitScheduledOnDate,
  isScheduleBlockOnDate,
} from "@/lib/date-utils";
import type { HabitStatus } from "@/lib/types";

export default function CalendarHistoryPage() {
  const {
    habits,
    habitLogs,
    scheduleBlocks,
    todayDate,
    setHabitStatus,
    updateBlockStatus,
  } = useNiva();

  const [view, setView] = useState<"monthly" | "weekly">("monthly");
  const [cursorDate, setCursorDate] = useState(todayDate);
  const [selectedDate, setSelectedDate] = useState(todayDate);

  const [cursorYear, cursorMonth0] = useMemo(() => {
    const [y, m] = cursorDate.split("-").map(Number);
    return [y, m - 1];
  }, [cursorDate]);

  const monthDays = useMemo(
    () => getMonthDays(cursorYear, cursorMonth0),
    [cursorYear, cursorMonth0]
  );

  const leadingPadding = useMemo(() => {
    if (monthDays.length === 0) return 0;
    return new Date(`${monthDays[0]}T00:00:00Z`).getUTCDay();
  }, [monthDays]);

  const weekDays = useMemo(() => {
    const dow = new Date(`${cursorDate}T00:00:00Z`).getUTCDay();
    return Array.from({ length: 7 }, (_, i) => addDays(cursorDate, i - dow));
  }, [cursorDate]);

  function shiftCursor(direction: -1 | 1) {
    if (view === "weekly") {
      setCursorDate((d) => addDays(d, direction * 7));
      return;
    }
    const dt = new Date(Date.UTC(cursorYear, cursorMonth0 + direction, 1));
    setCursorDate(dt.toISOString().slice(0, 10));
  }

  const selectedDayHabits = useMemo(() => {
    return habits
      .filter((h) => isHabitScheduledOnDate(h, selectedDate))
      .map((h) => {
        const log = habitLogs.find((l) => l.habitId === h.id && l.logDate === selectedDate);
        return {
          habit: h,
          status: (log?.status ?? "pending") as HabitStatus,
          rescheduledTo: log?.rescheduledTo ?? null,
        };
      });
  }, [habits, habitLogs, selectedDate]);

  const selectedDayBlocks = useMemo(() => {
    return scheduleBlocks
      .filter((b) => isScheduleBlockOnDate(b, selectedDate))
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [scheduleBlocks, selectedDate]);

  const monthTitle = useMemo(() => {
    return new Intl.DateTimeFormat("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(cursorYear, cursorMonth0, 1)));
  }, [cursorYear, cursorMonth0]);

  function renderDayCell(dateStr: string) {
    const dayLogs = habitLogs.filter((l) => l.logDate === dateStr);
    const completed = dayLogs.filter((l) => l.status === "completed").length;
    const rescheduled = dayLogs.filter((l) => l.status === "rescheduled").length;
    const skipped = dayLogs.filter((l) => l.status === "skipped").length;
    const isSelected = dateStr === selectedDate;
    const isToday = dateStr === todayDate;

    return (
      <button
        key={dateStr}
        type="button"
        onClick={() => setSelectedDate(dateStr)}
        className={`min-h-[76px] rounded-2xl border p-2 text-left flex flex-col justify-between transition cursor-pointer ${
          isSelected
            ? "border-[#D9A6AA] bg-[#ECC5C6]/35 shadow-sm"
            : isToday
              ? "border-[#A8B8A0] bg-[#A8B8A0]/15"
              : "border-[#E8D8CC] bg-white hover:bg-[#F5E9E7]/60"
        }`}
      >
        <div className="flex items-center justify-between w-full">
          <span className="text-xs font-semibold text-[#343434]">{Number(dateStr.slice(8))}</span>
          {isToday && <span className="text-[10px] text-[#858585]">Today</span>}
        </div>
        <div className="flex items-center gap-1 flex-wrap mt-2">
          {completed > 0 && (
            <span
              title={`${completed} completed`}
              className="h-2.5 w-2.5 rounded-full bg-[#A8B8A0]"
            />
          )}
          {rescheduled > 0 && (
            <span
              title={`${rescheduled} rescheduled`}
              className="h-2.5 w-2.5 rounded-full bg-[#D9A6AA]"
            />
          )}
          {skipped > 0 && (
            <span
              title={`${skipped} skipped`}
              className="h-2.5 w-2.5 rounded-full bg-[#E8D8CC]"
            />
          )}
        </div>
      </button>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-editorial text-3xl font-medium text-[#343434]">
              Calendar &amp; History
            </h1>
            <p className="text-sm text-[#858585] mt-1">
              Review past days gently and edit any accidental entries whenever you like.
            </p>
          </div>

          <div className="inline-flex rounded-2xl bg-white border border-[#E8D8CC] p-1">
            {(["monthly", "weekly"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`rounded-xl px-4 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                  view === v ? "bg-[#ECC5C6]/65 text-[#343434]" : "text-[#858585]"
                }`}
              >
                {v}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Calendar grid */}
          <div className="lg:col-span-2 niva-card p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-xl font-medium text-[#343434]">{monthTitle}</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => shiftCursor(-1)}
                  aria-label="Previous"
                  className="rounded-xl border border-[#E8D8CC] p-1.5 hover:bg-[#F5E9E7] cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCursorDate(todayDate);
                    setSelectedDate(todayDate);
                  }}
                  className="rounded-xl border border-[#E8D8CC] px-3 py-1 text-xs font-medium hover:bg-[#F5E9E7] cursor-pointer"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => shiftCursor(1)}
                  aria-label="Next"
                  className="rounded-xl border border-[#E8D8CC] p-1.5 hover:bg-[#F5E9E7] cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-2 text-center text-xs font-medium text-[#858585]">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>

            {view === "monthly" ? (
              <div className="grid grid-cols-7 gap-2">
                {Array.from({ length: leadingPadding }).map((_, i) => (
                  <div key={`pad-${i}`} />
                ))}
                {monthDays.map(renderDayCell)}
              </div>
            ) : (
              <div className="grid grid-cols-7 gap-2">{weekDays.map(renderDayCell)}</div>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-[#858585]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#A8B8A0]" /> Completed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#D9A6AA]" /> Rescheduled
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#E8D8CC]" /> Skipped
              </span>
            </div>
          </div>

          {/* Selected Date Inspector / Editor */}
          <div className="niva-card p-6 space-y-5">
            <div>
              <h2 className="font-editorial text-xl font-medium text-[#343434]">
                {selectedDate}
              </h2>
              <p className="text-xs text-[#858585] mt-0.5">
                Tap any status to fix an accidental entry.
              </p>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#858585]">
                Habits
              </h3>
              {selectedDayHabits.length === 0 ? (
                <p className="text-xs text-[#858585]">No habits scheduled for this date.</p>
              ) : (
                selectedDayHabits.map(({ habit, status }) => (
                  <div
                    key={habit.id}
                    className="rounded-2xl border border-[#E8D8CC] bg-[#F5E9E7]/45 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-[#343434]">{habit.name}</span>
                      <span className="text-xs text-[#858585]">
                        {formatReadableTime(habit.scheduledTime)}
                      </span>
                    </div>
                    <select
                      value={status}
                      onChange={(e) =>
                        setHabitStatus(habit.id, selectedDate, e.target.value as HabitStatus)
                      }
                      className="niva-input py-1.5 text-xs"
                    >
                      <option value="pending">Pending</option>
                      <option value="completed">Completed</option>
                      <option value="rescheduled">Rescheduled</option>
                      <option value="skipped">Skipped</option>
                    </select>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#858585]">
                Schedule blocks
              </h3>
              {selectedDayBlocks.length === 0 ? (
                <p className="text-xs text-[#858585]">No schedule blocks on this date.</p>
              ) : (
                selectedDayBlocks.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-2xl border border-[#E8D8CC] bg-white p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-[#343434]">{b.title}</span>
                      <span className="text-xs text-[#858585]">
                        {formatReadableTime(b.startTime)}
                      </span>
                    </div>
                    <select
                      value={b.status}
                      onChange={(e) =>
                        updateBlockStatus(b.id, e.target.value as typeof b.status)
                      }
                      className="niva-input py-1.5 text-xs"
                    >
                      <option value="pending">Pending</option>
                      <option value="in_progress">In progress</option>
                      <option value="completed">Completed</option>
                      <option value="rescheduled">Rescheduled</option>
                      <option value="skipped">Skipped</option>
                    </select>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
