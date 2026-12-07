"use client";

import React, { useMemo, useState } from "react";
import {
  Bell,
  Check,
  Edit3,
  GripVertical,
  Plus,
  RotateCcw,
  SkipForward,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ModalDialog } from "@/components/ModalDialog";
import { useNiva } from "@/components/NivaProvider";
import { DEFAULT_CATEGORIES } from "@/lib/constants";
import {
  addDays,
  formatReadableTime,
  getMonthDays,
  isHabitScheduledOnDate,
} from "@/lib/date-utils";
import type { Habit, HabitPriority, HabitRecurrence, HabitStatus } from "@/lib/types";

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function HabitsPage() {
  const { profile, habits, habitLogs, todayDate, setHabitStatus, refreshAll } = useNiva();

  const [view, setView] = useState<"daily" | "weekly" | "monthly">("daily");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [quickName, setQuickName] = useState("");
  const [draggedId, setDraggedId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [formName, setFormName] = useState("");
  const [formDesc, setFormDesc] = useState("");
  const [formCategory, setFormCategory] = useState("Morning Care");
  const [customCategoryInput, setCustomCategoryInput] = useState("");
  const [formTime, setFormTime] = useState("09:00");
  const [formDuration, setFormDuration] = useState(15);
  const [formPriority, setFormPriority] = useState<HabitPriority>("medium");
  const [formRecurrence, setFormRecurrence] = useState<HabitRecurrence>("daily");
  const [formCustomDays, setFormCustomDays] = useState<number[]>([1, 3, 5]);
  const [formNotes, setFormNotes] = useState("");
  const [formReminderEnabled, setFormReminderEnabled] = useState(false);
  const [formReminderBefore, setFormReminderBefore] = useState(10);
  const [saving, setSaving] = useState(false);

  const [rescheduleHabit, setRescheduleHabit] = useState<Habit | null>(null);
  const [rescheduleTime, setRescheduleTime] = useState("15:00");

  const categories = profile?.customCategories?.length
    ? profile.customCategories
    : DEFAULT_CATEGORIES;

  const filteredHabits = useMemo(() => {
    return habits.filter((h) =>
      selectedCategory === "All" ? true : h.category === selectedCategory
    );
  }, [habits, selectedCategory]);

  const weekDates = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => addDays(todayDate, i - 3));
  }, [todayDate]);

  const monthDates = useMemo(() => {
    const [y, m] = todayDate.split("-").map(Number);
    return getMonthDays(y, m - 1);
  }, [todayDate]);

  function openCreateModal() {
    setEditingHabit(null);
    setFormName("");
    setFormDesc("");
    setFormCategory(categories[0] || "Morning Care");
    setFormTime("09:00");
    setFormDuration(15);
    setFormPriority("medium");
    setFormRecurrence("daily");
    setFormCustomDays([1, 3, 5]);
    setFormNotes("");
    setFormReminderEnabled(false);
    setFormReminderBefore(10);
    setModalOpen(true);
  }

  function openEditModal(h: Habit) {
    setEditingHabit(h);
    setFormName(h.name);
    setFormDesc(h.description);
    setFormCategory(h.category);
    setFormTime(h.scheduledTime);
    setFormDuration(h.estimatedDurationMin);
    setFormPriority(h.priority);
    setFormRecurrence(h.recurrence);
    setFormCustomDays(h.customDays);
    setFormNotes(h.notes);
    setFormReminderEnabled(h.reminderEnabled);
    setFormReminderBefore(h.reminderMinutesBefore);
    setModalOpen(true);
  }

  async function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!quickName.trim()) return;
    const res = await fetch("/api/habits", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: quickName.trim(),
        category: selectedCategory === "All" ? categories[0] : selectedCategory,
      }),
    });
    if (res.ok) {
      setQuickName("");
      await refreshAll();
    }
  }

  async function handleAddCustomCategory() {
    const val = customCategoryInput.trim();
    if (!val || categories.includes(val)) return;
    const next = [...categories, val];
    await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customCategories: next }),
    });
    setFormCategory(val);
    setCustomCategoryInput("");
    await refreshAll();
  }

  async function handleSaveHabit(e: React.FormEvent) {
    e.preventDefault();
    if (!formName.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: formName.trim(),
        description: formDesc,
        category: formCategory,
        scheduledTime: formTime,
        estimatedDurationMin: formDuration,
        priority: formPriority,
        recurrence: formRecurrence,
        customDays: formRecurrence === "custom" ? formCustomDays : [],
        notes: formNotes,
        reminderEnabled: formReminderEnabled,
        reminderMinutesBefore: formReminderBefore,
      };
      const res = await fetch(
        editingHabit ? `/api/habits/${editingHabit.id}` : "/api/habits",
        {
          method: editingHabit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      if (res.ok) {
        setModalOpen(false);
        await refreshAll();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteHabit(id: string) {
    await fetch(`/api/habits/${id}`, { method: "DELETE" });
    await refreshAll();
  }

  async function reorderList(orderedIds: string[]) {
    await fetch("/api/habits", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedIds }),
    });
    await refreshAll();
  }

  async function handleDrop(targetId: string) {
    if (!draggedId || draggedId === targetId) return;
    const ids = habits.map((h) => h.id);
    const fromIdx = ids.indexOf(draggedId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, draggedId);
    setDraggedId(null);
    await reorderList(ids);
  }

  function getLogStatus(habitId: string, dateStr: string): HabitStatus {
    return (
      habitLogs.find((l) => l.habitId === habitId && l.logDate === dateStr)?.status ?? "pending"
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-editorial text-3xl font-medium text-[#343434]">Habits</h1>
            <p className="text-sm text-[#858585] mt-1">
              Gentle routines built for real life — if a day shifts, reschedule without guilt.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#D9A6AA] hover:bg-[#cc959a] px-4 py-2.5 text-sm font-semibold text-[#343434] cursor-pointer"
          >
            <Plus className="h-4 w-4" /> New habit
          </button>
        </div>

        {/* View switcher + Quick add + Category chips */}
        <div className="niva-card p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-2xl bg-[#F5E9E7] p-1">
              {(["daily", "weekly", "monthly"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setView(v)}
                  className={`rounded-xl px-4 py-1.5 text-xs font-semibold capitalize transition cursor-pointer ${
                    view === v ? "bg-white text-[#343434] shadow-sm" : "text-[#858585]"
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>

            <form onSubmit={handleQuickAdd} className="flex flex-1 min-w-[240px] max-w-md gap-2">
              <input
                type="text"
                className="niva-input"
                placeholder="Quick-add a habit..."
                value={quickName}
                onChange={(e) => setQuickName(e.target.value)}
              />
              <button
                type="submit"
                className="rounded-2xl bg-[#E8D8CC] hover:bg-[#dac5b4] px-4 py-2 text-xs font-semibold text-[#343434] shrink-0 cursor-pointer"
              >
                Add
              </button>
            </form>
          </div>

          <div className="flex flex-wrap gap-2">
            {["All", ...categories].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-full px-3.5 py-1 text-xs font-medium transition cursor-pointer ${
                  selectedCategory === cat
                    ? "bg-[#ECC5C6] text-[#343434]"
                    : "bg-[#F5E9E7] text-[#858585] hover:text-[#343434]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Daily View */}
        {view === "daily" && (
          <div className="space-y-3">
            {filteredHabits.length === 0 ? (
              <div className="niva-card p-8 text-center text-sm text-[#858585]">
                No habits in this category yet. Start with one small 5-minute routine.
              </div>
            ) : (
              filteredHabits.map((h) => {
                const status = getLogStatus(h.id, todayDate);
                const scheduledToday = isHabitScheduledOnDate(h, todayDate);
                return (
                  <div
                    key={h.id}
                    draggable
                    onDragStart={() => setDraggedId(h.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDrop(h.id)}
                    className={`niva-card p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 transition ${
                      status === "completed" ? "bg-[#A8B8A0]/15 border-[#A8B8A0]/60" : ""
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        title="Drag to reorder"
                        className="mt-1 text-[#858585] cursor-grab active:cursor-grabbing"
                      >
                        <GripVertical className="h-4 w-4" />
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setHabitStatus(
                            h.id,
                            todayDate,
                            status === "completed" ? "pending" : "completed"
                          )
                        }
                        aria-label={`Toggle ${h.name}`}
                        className={`mt-0.5 flex h-6 w-6 items-center justify-center rounded-full border shrink-0 transition cursor-pointer ${
                          status === "completed"
                            ? "bg-[#A8B8A0] border-[#A8B8A0] text-white"
                            : "border-[#D9A6AA] bg-white"
                        }`}
                      >
                        {status === "completed" && <Check className="h-3.5 w-3.5" />}
                      </button>

                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-base font-semibold ${
                              status === "completed"
                                ? "line-through text-[#858585]"
                                : "text-[#343434]"
                            }`}
                          >
                            {h.name}
                          </span>
                          <span className="rounded-full bg-[#F5E9E7] px-2.5 py-0.5 text-[11px] text-[#343434]">
                            {h.category}
                          </span>
                          <span className="rounded-full bg-[#E8D8CC]/60 px-2.5 py-0.5 text-[11px] capitalize text-[#858585]">
                            {h.priority}
                          </span>
                          {!scheduledToday && (
                            <span className="rounded-full bg-[#F5E9E7] px-2 py-0.5 text-[11px] text-[#858585]">
                              Off today ({h.recurrence})
                            </span>
                          )}
                          {status !== "pending" && status !== "completed" && (
                            <span className="rounded-full bg-[#ECC5C6]/70 px-2.5 py-0.5 text-[11px] capitalize text-[#343434]">
                              {status}
                            </span>
                          )}
                        </div>
                        {h.description && (
                          <p className="text-xs text-[#858585]">{h.description}</p>
                        )}
                        <p className="text-xs text-[#858585] flex flex-wrap items-center gap-2">
                          <span>{formatReadableTime(h.scheduledTime)}</span>
                          <span>•</span>
                          <span>{h.estimatedDurationMin} min</span>
                          <span>•</span>
                          <span className="capitalize">{h.recurrence}</span>
                          {h.reminderEnabled && (
                            <span className="inline-flex items-center gap-1 text-[#343434]">
                              • <Bell className="h-3 w-3 text-[#D9A6AA]" />{" "}
                              {h.reminderMinutesBefore}m before
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0 pl-9 md:pl-0">
                      <button
                        type="button"
                        onClick={() => {
                          setRescheduleHabit(h);
                          setRescheduleTime(h.scheduledTime);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#E8D8CC] px-3 py-1.5 text-xs text-[#343434] hover:bg-[#F5E9E7] cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Reschedule
                      </button>
                      <button
                        type="button"
                        onClick={() => setHabitStatus(h.id, todayDate, "skipped")}
                        className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs text-[#858585] hover:bg-[#F5E9E7] cursor-pointer"
                      >
                        <SkipForward className="h-3.5 w-3.5" /> Skip
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(h)}
                        aria-label={`Edit ${h.name}`}
                        className="rounded-xl p-1.5 text-[#858585] hover:bg-[#F5E9E7] hover:text-[#343434] cursor-pointer"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteHabit(h.id)}
                        aria-label={`Delete ${h.name}`}
                        className="rounded-xl p-1.5 text-[#858585] hover:bg-[#ECC5C6]/50 hover:text-[#343434] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Weekly View */}
        {view === "weekly" && (
          <div className="niva-card p-5 overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="border-b border-[#E8D8CC] text-xs text-[#858585]">
                  <th className="py-2 pr-4 font-medium">Habit</th>
                  {weekDates.map((d) => (
                    <th key={d} className="py-2 px-2 text-center font-medium">
                      <div>{WEEKDAY_LABELS[new Date(`${d}T00:00:00Z`).getUTCDay()]}</div>
                      <div className={d === todayDate ? "text-[#343434] font-bold" : ""}>
                        {d.slice(5)}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8D8CC]/60">
                {filteredHabits.map((h) => (
                  <tr key={h.id}>
                    <td className="py-3 pr-4 text-sm font-medium text-[#343434]">{h.name}</td>
                    {weekDates.map((d) => {
                      const status = getLogStatus(h.id, d);
                      const nextStatus: HabitStatus =
                        status === "completed" ? "pending" : "completed";
                      return (
                        <td key={d} className="py-3 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => setHabitStatus(h.id, d, nextStatus)}
                            title={`${h.name} on ${d}: ${status}`}
                            className={`h-7 w-7 rounded-full inline-flex items-center justify-center border text-xs transition cursor-pointer ${
                              status === "completed"
                                ? "bg-[#A8B8A0] border-[#A8B8A0] text-white"
                                : status === "rescheduled"
                                  ? "bg-[#E8D8CC] border-[#D9A6AA] text-[#343434]"
                                  : status === "skipped"
                                    ? "bg-[#F5E9E7] border-[#E8D8CC] text-[#858585]"
                                    : "bg-white border-[#E8D8CC] hover:border-[#D9A6AA]"
                            }`}
                          >
                            {status === "completed"
                              ? "✓"
                              : status === "rescheduled"
                                ? "↻"
                                : status === "skipped"
                                  ? "–"
                                  : ""}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Monthly View */}
        {view === "monthly" && (
          <div className="niva-card p-6 space-y-4">
            <h2 className="font-editorial text-xl font-medium text-[#343434]">
              Monthly gentle overview ({todayDate.slice(0, 7)})
            </h2>
            <div className="grid grid-cols-7 gap-2">
              {monthDates.map((d) => {
                const dayLogs = habitLogs.filter((l) => l.logDate === d);
                const done = dayLogs.filter((l) => l.status === "completed").length;
                const scheduled = filteredHabits.filter((h) => isHabitScheduledOnDate(h, d)).length;
                return (
                  <div
                    key={d}
                    className={`rounded-2xl border p-2.5 text-center ${
                      d === todayDate
                        ? "border-[#D9A6AA] bg-[#ECC5C6]/25"
                        : "border-[#E8D8CC] bg-[#F5E9E7]/40"
                    }`}
                  >
                    <p className="text-xs font-semibold text-[#343434]">{Number(d.slice(8))}</p>
                    <p className="text-[11px] text-[#858585] mt-1">
                      {done}/{scheduled || 0}
                    </p>
                    <div className="mt-1.5 flex justify-center gap-1">
                      {done > 0 && <span className="h-2 w-2 rounded-full bg-[#A8B8A0]" />}
                      {dayLogs.some((l) => l.status === "rescheduled") && (
                        <span className="h-2 w-2 rounded-full bg-[#D9A6AA]" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Create/Edit Habit Dialog */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingHabit ? "Edit habit" : "Create gentle habit"}
        subtitle="Keep expectations light and realistic for low-energy days too."
      >
        <form onSubmit={handleSaveHabit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#343434] mb-1">Habit name</label>
            <input
              type="text"
              autoFocus
              required
              className="niva-input"
              placeholder="e.g., Take morning medication"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#343434] mb-1">Description</label>
            <input
              type="text"
              className="niva-input"
              placeholder="Tiny cue or helpful context"
              value={formDesc}
              onChange={(e) => setFormDesc(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#343434] mb-1">Category</label>
              <select
                className="niva-input"
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value)}
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#343434] mb-1">
                New custom category
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  className="niva-input"
                  placeholder="Optional"
                  value={customCategoryInput}
                  onChange={(e) => setCustomCategoryInput(e.target.value)}
                />
                <button
                  type="button"
                  onClick={handleAddCustomCategory}
                  className="rounded-xl bg-[#E8D8CC] px-3 text-xs font-semibold cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#343434] mb-1">Time</label>
              <input
                type="time"
                className="niva-input"
                value={formTime}
                onChange={(e) => setFormTime(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#343434] mb-1">Duration (m)</label>
              <input
                type="number"
                min={1}
                max={480}
                className="niva-input"
                value={formDuration}
                onChange={(e) => setFormDuration(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#343434] mb-1">Priority</label>
              <select
                className="niva-input"
                value={formPriority}
                onChange={(e) => setFormPriority(e.target.value as HabitPriority)}
              >
                <option value="gentle">Gentle</option>
                <option value="medium">Medium</option>
                <option value="important">Important</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#343434] mb-1">Recurrence</label>
            <select
              className="niva-input"
              value={formRecurrence}
              onChange={(e) => setFormRecurrence(e.target.value as HabitRecurrence)}
            >
              <option value="daily">Daily</option>
              <option value="weekdays">Weekdays (Mon–Fri)</option>
              <option value="weekends">Weekends (Sat–Sun)</option>
              <option value="custom">Custom days</option>
            </select>
            {formRecurrence === "custom" && (
              <div className="flex gap-1.5 mt-2">
                {WEEKDAY_LABELS.map((lbl, idx) => {
                  const active = formCustomDays.includes(idx);
                  return (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() =>
                        setFormCustomDays((prev) =>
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

          <div className="rounded-2xl bg-[#F5E9E7]/70 p-3.5 space-y-2">
            <label className="flex items-center justify-between text-xs font-medium text-[#343434] cursor-pointer">
              <span>Enable custom reminder for this habit</span>
              <input
                type="checkbox"
                checked={formReminderEnabled}
                onChange={(e) => setFormReminderEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#D9A6AA]"
              />
            </label>
            {formReminderEnabled && (
              <div className="flex items-center gap-2 text-xs text-[#858585]">
                <span>Remind me</span>
                <input
                  type="number"
                  min={0}
                  max={120}
                  className="w-20 rounded-xl border border-[#E8D8CC] bg-white px-2 py-1 text-[#343434]"
                  value={formReminderBefore}
                  onChange={(e) => setFormReminderBefore(Number(e.target.value))}
                />
                <span>minutes before</span>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#343434] mb-1">Optional notes</label>
            <textarea
              rows={2}
              className="niva-input"
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
            />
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
              {saving ? "Saving..." : editingHabit ? "Save changes" : "Create habit"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Reschedule Habit Dialog */}
      <ModalDialog
        open={Boolean(rescheduleHabit)}
        onClose={() => setRescheduleHabit(null)}
        title={rescheduleHabit ? `Reschedule "${rescheduleHabit.name}"` : "Reschedule"}
        subtitle="Missed habits are never treated as failure. Pick another time that works."
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!rescheduleHabit) return;
            await setHabitStatus(rescheduleHabit.id, todayDate, "rescheduled", rescheduleTime);
            setRescheduleHabit(null);
          }}
          className="space-y-4"
        >
          <input
            type="time"
            required
            className="niva-input"
            value={rescheduleTime}
            onChange={(e) => setRescheduleTime(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRescheduleHabit(null)}
              className="rounded-2xl px-4 py-2 text-sm text-[#858585] hover:bg-[#F5E9E7] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-2xl bg-[#D9A6AA] px-5 py-2 text-sm font-semibold text-[#343434] cursor-pointer"
            >
              Move habit
            </button>
          </div>
        </form>
      </ModalDialog>
    </AppShell>
  );
}
