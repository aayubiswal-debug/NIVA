"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  Coffee,
  Edit3,
  GripVertical,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ModalDialog } from "@/components/ModalDialog";
import { useNiva } from "@/components/NivaProvider";
import {
  formatLocalTimeHHMM,
  formatReadableTime,
  getTimeAwarenessState,
  isScheduleBlockOnDate,
} from "@/lib/date-utils";
import type { ScheduleBlock, ScheduleBlockType, ScheduleRecurrence } from "@/lib/types";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function SchedulePage() {
  const { profile, scheduleBlocks, todayDate, updateBlockStatus, refreshAll } = useNiva();
  const [selectedDate, setSelectedDate] = useState(todayDate);
  const [draggedId, setDraggedId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduleBlock | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [blockDate, setBlockDate] = useState(todayDate);
  const [startTime, setStartTime] = useState("10:00");
  const [durationMin, setDurationMin] = useState(25);
  const [blockType, setBlockType] = useState<ScheduleBlockType>("task");
  const [recurrence, setRecurrence] = useState<ScheduleRecurrence>("once");
  const [weekdayMask, setWeekdayMask] = useState<number[]>([1, 2, 3, 4, 5]);
  const [saving, setSaving] = useState(false);

  const nowHHMM = formatLocalTimeHHMM(new Date(), profile?.timezone);

  const dayBlocks = useMemo(() => {
    return scheduleBlocks
      .filter((b) => isScheduleBlockOnDate(b, selectedDate))
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [scheduleBlocks, selectedDate]);

  function openNew(presetType: ScheduleBlockType = "task") {
    setEditing(null);
    setTitle(presetType === "break" ? "Gentle rest break" : "");
    setDescription("");
    setBlockDate(selectedDate);
    setStartTime("10:00");
    setDurationMin(presetType === "break" ? 10 : 25);
    setBlockType(presetType);
    setRecurrence("once");
    setWeekdayMask([1, 2, 3, 4, 5]);
    setModalOpen(true);
  }

  function openEdit(b: ScheduleBlock) {
    setEditing(b);
    setTitle(b.title);
    setDescription(b.description);
    setBlockDate(b.blockDate);
    setStartTime(b.startTime);
    setDurationMin(b.durationMin);
    setBlockType(b.blockType);
    setRecurrence(b.recurrence);
    setWeekdayMask(b.weekdayMask);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description,
        blockDate,
        startTime,
        durationMin,
        blockType,
        recurrence,
        weekdayMask: recurrence === "custom" ? weekdayMask : [],
      };
      const res = await fetch(editing ? `/api/schedule/${editing.id}` : "/api/schedule", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setModalOpen(false);
        await refreshAll();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    await fetch(`/api/schedule/${id}`, { method: "DELETE" });
    await refreshAll();
  }

  async function handleDrop(targetId: string) {
    if (!draggedId || draggedId === targetId) return;
    const ids = dayBlocks.map((b) => b.id);
    const fromIdx = ids.indexOf(draggedId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, draggedId);
    setDraggedId(null);
    await fetch("/api/schedule", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedIds: ids }),
    });
    await refreshAll();
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-editorial text-3xl font-medium text-[#343434]">
              Smart Daily Schedule
            </h1>
            <p className="text-sm text-[#858585] mt-1">
              Build flexible time blocks, protect breaks, and adjust smoothly as your day unfolds.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              className="rounded-2xl border border-[#E8D8CC] bg-white px-3.5 py-2 text-sm text-[#343434]"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
            <button
              type="button"
              onClick={() => openNew("break")}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-[#E8D8CC] bg-white hover:bg-[#F5E9E7] px-3.5 py-2 text-sm font-medium text-[#343434] cursor-pointer"
            >
              <Coffee className="h-4 w-4" /> Add break
            </button>
            <button
              type="button"
              onClick={() => openNew("task")}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-[#D9A6AA] hover:bg-[#cc959a] px-4 py-2 text-sm font-semibold text-[#343434] cursor-pointer"
            >
              <Plus className="h-4 w-4" /> Add time block
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {dayBlocks.length === 0 ? (
            <div className="niva-card p-8 text-center text-sm text-[#858585]">
              No blocks scheduled for {selectedDate}. Add a gentle time block or a rest break.
            </div>
          ) : (
            dayBlocks.map((b) => {
              const awareness = getTimeAwarenessState(
                b.startTime,
                b.durationMin,
                b.status,
                selectedDate,
                todayDate,
                nowHHMM
              );

              return (
                <div
                  key={b.id}
                  draggable
                  onDragStart={() => setDraggedId(b.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDrop(b.id)}
                  className={`niva-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                    b.blockType === "break"
                      ? "bg-[#A8B8A0]/15 border-[#A8B8A0]/50"
                      : awareness === "now"
                        ? "ring-2 ring-[#D9A6AA]"
                        : ""
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-1 text-[#858585] cursor-grab">
                      <GripVertical className="h-4 w-4" />
                    </span>
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[#F5E9E7] px-3 py-0.5 text-xs font-semibold text-[#343434]">
                          {formatReadableTime(b.startTime)}
                        </span>
                        <span className="text-xs text-[#858585]">{b.durationMin} min</span>
                        <span className="rounded-full bg-[#E8D8CC]/60 px-2.5 py-0.5 text-[11px] capitalize text-[#343434]">
                          {b.blockType}
                        </span>
                        {b.recurrence !== "once" && (
                          <span className="rounded-full bg-white border border-[#E8D8CC] px-2.5 py-0.5 text-[11px] capitalize text-[#858585]">
                            {b.recurrence}
                          </span>
                        )}
                        {awareness === "overdue" && (
                          <span className="rounded-full bg-[#ECC5C6]/70 px-2.5 py-0.5 text-[11px] font-medium text-[#343434]">
                            Pending / past window
                          </span>
                        )}
                        {awareness === "now" && (
                          <span className="rounded-full bg-[#A8B8A0]/45 px-2.5 py-0.5 text-[11px] font-medium text-[#343434]">
                            Now
                          </span>
                        )}
                      </div>
                      <p
                        className={`text-base font-semibold ${
                          b.status === "completed"
                            ? "line-through text-[#858585]"
                            : "text-[#343434]"
                        }`}
                      >
                        {b.title}
                      </p>
                      {b.description && (
                        <p className="text-xs text-[#858585]">{b.description}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 pl-7 lg:pl-0">
                    {b.status !== "completed" && b.status !== "skipped" ? (
                      <>
                        <Link
                          href={`/focus?title=${encodeURIComponent(b.title)}&duration=${b.durationMin}`}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#A8B8A0] px-3 py-1.5 text-xs font-semibold text-[#343434]"
                        >
                          <Play className="h-3 w-3" /> Start now
                        </Link>
                        <button
                          type="button"
                          onClick={() => updateBlockStatus(b.id, "rescheduled")}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#E8D8CC] px-2.5 py-1.5 text-xs text-[#343434] hover:bg-[#F5E9E7] cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" /> Reschedule
                        </button>
                        <button
                          type="button"
                          onClick={() => updateBlockStatus(b.id, "skipped")}
                          className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs text-[#858585] hover:bg-[#F5E9E7] cursor-pointer"
                        >
                          <SkipForward className="h-3 w-3" /> Skip
                        </button>
                        <button
                          type="button"
                          onClick={() => updateBlockStatus(b.id, "completed")}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#ECC5C6]/75 px-3 py-1.5 text-xs font-semibold text-[#343434] cursor-pointer"
                        >
                          <Check className="h-3 w-3" /> Complete
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => updateBlockStatus(b.id, "pending")}
                        className="text-xs text-[#858585] underline cursor-pointer"
                      >
                        Reopen ({b.status})
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openEdit(b)}
                      aria-label={`Edit ${b.title}`}
                      className="rounded-xl p-1.5 text-[#858585] hover:bg-[#F5E9E7] cursor-pointer"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(b.id)}
                      aria-label={`Delete ${b.title}`}
                      className="rounded-xl p-1.5 text-[#858585] hover:bg-[#ECC5C6]/50 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit time block" : "Add schedule block"}
        subtitle="Leave generous gaps between blocks so transitions feel calm."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#343434] mb-1">Activity title</label>
            <input
              type="text"
              autoFocus
              required
              className="niva-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#343434] mb-1">Description</label>
            <input
              type="text"
              className="niva-input"
              placeholder="What is the tiniest starting step?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-medium text-[#343434] mb-1">Date</label>
              <input
                type="date"
                className="niva-input"
                value={blockDate}
                onChange={(e) => setBlockDate(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#343434] mb-1">Start</label>
              <input
                type="time"
                className="niva-input"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#343434] mb-1">Minutes</label>
              <input
                type="number"
                min={1}
                max={480}
                className="niva-input"
                value={durationMin}
                onChange={(e) => setDurationMin(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#343434] mb-1">Type</label>
              <select
                className="niva-input"
                value={blockType}
                onChange={(e) => setBlockType(e.target.value as ScheduleBlockType)}
              >
                <option value="task">Task</option>
                <option value="routine">Routine</option>
                <option value="break">Break</option>
                <option value="habit">Habit</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#343434] mb-1">Recurrence</label>
            <select
              className="niva-input"
              value={recurrence}
              onChange={(e) => setRecurrence(e.target.value as ScheduleRecurrence)}
            >
              <option value="once">One-time</option>
              <option value="daily">Daily routine</option>
              <option value="weekdays">Weekdays (Mon–Fri)</option>
              <option value="weekends">Weekends</option>
              <option value="custom">Weekday-specific</option>
            </select>

            {recurrence === "custom" && (
              <div className="flex gap-1.5 mt-2">
                {WEEKDAYS.map((lbl, idx) => {
                  const active = weekdayMask.includes(idx);
                  return (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() =>
                        setWeekdayMask((prev) =>
                          active ? prev.filter((d) => d !== idx) : [...prev, idx]
                        )
                      }
                      className={`flex-1 rounded-xl py-1.5 text-xs font-medium cursor-pointer ${
                        active ? "bg-[#D9A6AA] text-[#343434]" : "bg-[#F5E9E7] text-[#858585]"
                      }`}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-2xl px-4 py-2 text-sm text-[#858585] hover:bg-[#F5E9E7] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-2xl bg-[#D9A6AA] hover:bg-[#cc959a] px-5 py-2 text-sm font-semibold text-[#343434] cursor-pointer"
            >
              {saving ? "Saving..." : editing ? "Save block" : "Add block"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </AppShell>
  );
}
