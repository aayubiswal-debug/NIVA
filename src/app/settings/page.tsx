"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Download, ShieldAlert, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ModalDialog } from "@/components/ModalDialog";
import { useNiva } from "@/components/NivaProvider";

export default function SettingsPage() {
  const { profile, integrations, refreshAll } = useNiva();

  const [displayName, setDisplayName] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [wakeTime, setWakeTime] = useState("08:00");
  const [sleepTime, setSleepTime] = useState("23:00");
  const [dailyRoutine, setDailyRoutine] = useState("");
  const [aiEnabled, setAiEnabled] = useState(true);
  const [shareJournalWithAi, setShareJournalWithAi] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setTimezone(profile.timezone);
      setWakeTime(profile.wakeTime);
      setSleepTime(profile.sleepTime);
      setDailyRoutine(profile.dailyRoutine);
      setAiEnabled(profile.aiEnabled);
      setShareJournalWithAi(profile.shareJournalWithAi);
    }
  }, [profile]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedOk(false);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName,
          timezone,
          wakeTime,
          sleepTime,
          dailyRoutine,
          aiEnabled,
          shareJournalWithAi,
        }),
      });
      if (res.ok) {
        await refreshAll();
        setSavedOk(true);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteAccount(e: React.FormEvent) {
    e.preventDefault();
    setDeleteError(null);
    const res = await fetch("/api/profile", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmText: deleteConfirm }),
    });
    const data = await res.json();
    if (!res.ok) {
      setDeleteError(data.error || "Could not delete account");
      return;
    }
    setDeleteDialogOpen(false);
    await refreshAll();
  }

  return (
    <AppShell>
      <div className="space-y-6 max-w-4xl">
        <div>
          <h1 className="font-editorial text-3xl font-medium text-[#343434]">Settings</h1>
          <p className="text-sm text-[#858585] mt-1">
            Personal preferences, privacy controls, data export, and honest integration status.
          </p>
        </div>

        <form onSubmit={handleSave} className="niva-card p-6 space-y-4">
          <h2 className="font-editorial text-xl font-medium text-[#343434]">
            Personal rhythm &amp; AI privacy
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#343434] mb-1">Display name</label>
              <input
                type="text"
                className="niva-input"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#343434] mb-1">Time zone</label>
              <input
                type="text"
                className="niva-input"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#343434] mb-1">
                Typical waking time
              </label>
              <input
                type="time"
                className="niva-input"
                value={wakeTime}
                onChange={(e) => setWakeTime(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#343434] mb-1">
                Typical sleeping time
              </label>
              <input
                type="time"
                className="niva-input"
                value={sleepTime}
                onChange={(e) => setSleepTime(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#343434] mb-1">
              Daily routine notes
            </label>
            <textarea
              rows={3}
              className="niva-input"
              value={dailyRoutine}
              onChange={(e) => setDailyRoutine(e.target.value)}
            />
          </div>

          <div className="space-y-2.5 pt-2">
            <label className="flex items-center justify-between rounded-2xl border border-[#E8D8CC] p-3.5 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-[#343434]">Enable NIVA AI Companion</p>
                <p className="text-xs text-[#858585]">
                  Disable anytime to use NIVA purely as a calm habit &amp; schedule planner.
                </p>
              </div>
              <input
                type="checkbox"
                checked={aiEnabled}
                onChange={(e) => setAiEnabled(e.target.checked)}
                className="h-5 w-5 accent-[#D9A6AA]"
              />
            </label>

            <label className="flex items-center justify-between rounded-2xl border border-[#E8D8CC] p-3.5 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-[#343434]">
                  Allow NIVA AI to read recent journal entries
                </p>
                <p className="text-xs text-[#858585]">
                  Off by default. Your journal stays strictly private unless you opt in.
                </p>
              </div>
              <input
                type="checkbox"
                checked={shareJournalWithAi}
                onChange={(e) => setShareJournalWithAi(e.target.checked)}
                className="h-5 w-5 accent-[#D9A6AA]"
              />
            </label>
          </div>

          <div className="flex items-center justify-between pt-2">
            <div className="flex items-center gap-3">
              {savedOk && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#343434]">
                  <Check className="h-4 w-4 text-[#A8B8A0]" /> Saved
                </span>
              )}
              <Link href="/onboarding" className="text-xs text-[#858585] underline">
                Revisit onboarding
              </Link>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="rounded-2xl bg-[#D9A6AA] hover:bg-[#cc959a] px-5 py-2.5 text-sm font-semibold text-[#343434] cursor-pointer"
            >
              {saving ? "Saving..." : "Save settings"}
            </button>
          </div>
        </form>

        {/* Honest Integration Status */}
        {integrations && (
          <section className="niva-card p-6 space-y-4">
            <h2 className="font-editorial text-xl font-medium text-[#343434]">
              Backend integration status
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-2xl border border-[#E8D8CC] p-3.5">
                <p className="font-semibold text-[#343434]">Database &amp; Auth</p>
                <p className="text-[#858585] mt-1">{integrations.database.label}</p>
              </div>
              <div className="rounded-2xl border border-[#E8D8CC] p-3.5">
                <p className="font-semibold text-[#343434]">
                  LLM ({integrations.llm.provider} / {integrations.llm.model})
                </p>
                <p className="text-[#858585] mt-1">
                  {integrations.llm.configured
                    ? "Connected"
                    : `Disconnected — set ${integrations.llm.missingEnv.join(", ")}`}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E8D8CC] p-3.5">
                <p className="font-semibold text-[#343434]">Email ({integrations.email.provider})</p>
                <p className="text-[#858585] mt-1">
                  {integrations.email.configured
                    ? "Connected"
                    : `Disconnected — set ${integrations.email.missingEnv.join(", ")}`}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E8D8CC] p-3.5">
                <p className="font-semibold text-[#343434]">
                  Voice TTS ({integrations.tts.provider})
                </p>
                <p className="text-[#858585] mt-1">
                  {integrations.tts.configured
                    ? "Connected"
                    : `Disconnected — set ${integrations.tts.missingEnv.join(", ")}`}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E8D8CC] p-3.5">
                <p className="font-semibold text-[#343434]">Web Push (VAPID)</p>
                <p className="text-[#858585] mt-1">
                  {integrations.webPush.configured
                    ? "Connected"
                    : `Disconnected — set ${integrations.webPush.missingEnv.join(", ")}`}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E8D8CC] p-3.5">
                <p className="font-semibold text-[#343434]">
                  Automated Calls ({integrations.telephony.provider})
                </p>
                <p className="text-[#858585] mt-1">
                  {integrations.telephony.configured
                    ? "Connected"
                    : `Disconnected — set ${integrations.telephony.missingEnv.join(", ")}`}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Data Export & Account Deletion */}
        <section className="niva-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-xl font-medium text-[#343434]">
              Your data &amp; privacy rights
            </h2>
            <p className="text-xs text-[#858585] mt-1">
              Export all habits, schedules, journal entries, and consent logs as JSON, or delete
              your account permanently.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href="/api/export"
              className="inline-flex items-center gap-2 rounded-2xl border border-[#E8D8CC] bg-white hover:bg-[#F5E9E7] px-4 py-2.5 text-xs font-semibold text-[#343434]"
            >
              <Download className="h-4 w-4" /> Export JSON
            </a>
            <button
              type="button"
              onClick={() => setDeleteDialogOpen(true)}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#ECC5C6]/70 hover:bg-[#D9A6AA] px-4 py-2.5 text-xs font-semibold text-[#343434] cursor-pointer"
            >
              <Trash2 className="h-4 w-4" /> Delete account
            </button>
          </div>
        </section>
      </div>

      <ModalDialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        title="Permanently delete your account?"
        subtitle="This removes your profile, habits, schedule, journal entries, and logs permanently."
      >
        <form onSubmit={handleDeleteAccount} className="space-y-4">
          <div className="rounded-2xl bg-[#ECC5C6]/35 border border-[#D9A6AA] p-3 flex items-start gap-2 text-xs text-[#343434]">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Consider downloading your JSON export first. Type <strong>DELETE</strong> below to
              confirm.
            </span>
          </div>
          <input
            type="text"
            className="niva-input"
            placeholder="Type DELETE to confirm"
            value={deleteConfirm}
            onChange={(e) => setDeleteConfirm(e.target.value)}
          />
          {deleteError && <p className="text-xs text-[#343434]">{deleteError}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              autoFocus
              onClick={() => setDeleteDialogOpen(false)}
              className="rounded-2xl px-4 py-2 text-sm text-[#858585] hover:bg-[#F5E9E7] cursor-pointer"
            >
              Keep my account
            </button>
            <button
              type="submit"
              className="rounded-2xl bg-[#D9A6AA] px-4 py-2 text-sm font-semibold text-[#343434] cursor-pointer"
            >
              Permanently delete
            </button>
          </div>
        </form>
      </ModalDialog>
    </AppShell>
  );
}
