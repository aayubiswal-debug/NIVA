"use client";

import React, { useEffect, useState } from "react";
import { Check, Lock, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useNiva } from "@/components/NivaProvider";
import { JOURNAL_PROMPTS } from "@/lib/constants";
import type { JournalEntry } from "@/lib/types";

export default function JournalPage() {
  const { profile, todayDate, refreshAll } = useNiva();
  const [selectedDate, setSelectedDate] = useState(todayDate);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [form, setForm] = useState({
    howWasToday: "",
    wentWell: "",
    distractedMe: "",
    startingDifficult: "",
    tomorrowEasier: "",
    freeText: "",
  });
  const [saving, setSaving] = useState(false);
  const [savedNote, setSavedNote] = useState(false);

  async function loadEntries() {
    const res = await fetch("/api/journal", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setEntries(data.entries ?? []);
    }
  }

  useEffect(() => {
    loadEntries();
  }, []);

  useEffect(() => {
    const match = entries.find((e) => e.entryDate === selectedDate);
    if (match) {
      setForm({
        howWasToday: match.howWasToday,
        wentWell: match.wentWell,
        distractedMe: match.distractedMe,
        startingDifficult: match.startingDifficult,
        tomorrowEasier: match.tomorrowEasier,
        freeText: match.freeText,
      });
    } else {
      setForm({
        howWasToday: "",
        wentWell: "",
        distractedMe: "",
        startingDifficult: "",
        tomorrowEasier: "",
        freeText: "",
      });
    }
    setSavedNote(false);
  }, [selectedDate, entries]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/journal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entryDate: selectedDate, ...form }),
      });
      if (res.ok) {
        await loadEntries();
        setSavedNote(true);
      }
    } finally {
      setSaving(false);
    }
  }

  async function toggleAiJournalAccess(enabled: boolean) {
    await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shareJournalWithAi: enabled }),
    });
    await refreshAll();
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-editorial text-3xl font-medium text-[#343434]">
              Daily Reflection Journal
            </h1>
            <p className="text-sm text-[#858585] mt-1">
              A quiet, private space to notice how today felt — zero pressure to write a lot.
            </p>
          </div>
          <input
            type="date"
            className="rounded-2xl border border-[#E8D8CC] bg-white px-3.5 py-2 text-sm text-[#343434]"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
          />
        </div>

        {/* Strict Privacy Control */}
        <div className="niva-soft-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-[#A8B8A0]/30 p-2 text-[#343434] mt-0.5">
              {profile?.shareJournalWithAi ? (
                <ShieldCheck className="h-4 w-4" />
              ) : (
                <Lock className="h-4 w-4" />
              )}
            </div>
            <div>
              <p className="text-sm font-semibold text-[#343434]">
                Journal privacy: {profile?.shareJournalWithAi ? "Shared with NIVA AI (opt-in)" : "Strictly Private"}
              </p>
              <p className="text-xs text-[#858585] mt-0.5">
                Journal contents are never transmitted to any AI model unless you explicitly enable
                this toggle.
              </p>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#343434] shrink-0 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(profile?.shareJournalWithAi)}
              onChange={(e) => toggleAiJournalAccess(e.target.checked)}
              className="h-4 w-4 accent-[#D9A6AA]"
            />
            Allow NIVA AI to read recent entries
          </label>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleSave} className="lg:col-span-2 niva-card p-6 space-y-4">
            <h2 className="font-editorial text-xl font-medium text-[#343434]">
              Reflection for {selectedDate}
            </h2>

            {JOURNAL_PROMPTS.map((p) => (
              <div key={p.key}>
                <label className="block text-xs font-semibold text-[#343434] mb-1.5">
                  {p.question}
                </label>
                <textarea
                  rows={2}
                  className="niva-input"
                  placeholder={p.placeholder}
                  value={form[p.key]}
                  onChange={(e) => setForm((prev) => ({ ...prev, [p.key]: e.target.value }))}
                />
              </div>
            ))}

            <div>
              <label className="block text-xs font-semibold text-[#343434] mb-1.5">
                Anything else on your mind (free text)
              </label>
              <textarea
                rows={4}
                className="niva-input"
                placeholder="Write freely without editing..."
                value={form.freeText}
                onChange={(e) => setForm((prev) => ({ ...prev, freeText: e.target.value }))}
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              {savedNote ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#343434]">
                  <Check className="h-4 w-4 text-[#A8B8A0]" /> Entry saved privately
                </span>
              ) : (
                <span className="text-xs text-[#858585]">You can revisit and edit any date.</span>
              )}
              <button
                type="submit"
                disabled={saving}
                className="rounded-2xl bg-[#D9A6AA] hover:bg-[#cc959a] px-5 py-2.5 text-sm font-semibold text-[#343434] cursor-pointer"
              >
                {saving ? "Saving..." : "Save entry"}
              </button>
            </div>
          </form>

          {/* Past Entries Sidebar */}
          <div className="niva-card p-5 space-y-3 h-fit">
            <h2 className="font-editorial text-lg font-medium text-[#343434]">
              Calendar journal history
            </h2>
            {entries.length === 0 ? (
              <p className="text-xs text-[#858585]">
                Your saved reflections will appear here by date.
              </p>
            ) : (
              <div className="space-y-2 max-h-[420px] overflow-y-auto">
                {entries.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setSelectedDate(entry.entryDate)}
                    className={`w-full text-left rounded-2xl border p-3 transition cursor-pointer ${
                      entry.entryDate === selectedDate
                        ? "border-[#D9A6AA] bg-[#ECC5C6]/30"
                        : "border-[#E8D8CC] bg-[#F5E9E7]/45 hover:bg-[#F5E9E7]"
                    }`}
                  >
                    <p className="text-xs font-semibold text-[#343434]">{entry.entryDate}</p>
                    <p className="text-xs text-[#858585] truncate mt-0.5">
                      {entry.howWasToday || entry.wentWell || entry.freeText || "Reflection saved"}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
