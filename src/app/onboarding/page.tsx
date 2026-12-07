"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Plus, ShieldCheck, SkipForward, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { NivaMascot, NivaWordmark } from "@/components/NivaBrand";
import { useNiva } from "@/components/NivaProvider";
import { NOTIFICATION_CHANNELS } from "@/lib/constants";

interface StarterHabit {
  name: string;
  category: string;
  scheduledTime: string;
  estimatedDurationMin: number;
  priority: "gentle" | "medium" | "important";
  recurrence: "daily" | "weekdays" | "weekends" | "custom";
}

const SUGGESTED_HABITS: StarterHabit[] = [
  {
    name: "Drink a glass of water",
    category: "Morning Care",
    scheduledTime: "08:30",
    estimatedDurationMin: 3,
    priority: "gentle",
    recurrence: "daily",
  },
  {
    name: "5-minute gentle start on main task",
    category: "Focus & Study",
    scheduledTime: "10:00",
    estimatedDurationMin: 15,
    priority: "important",
    recurrence: "weekdays",
  },
  {
    name: "Stretch & step away from screen",
    category: "Movement",
    scheduledTime: "15:00",
    estimatedDurationMin: 10,
    priority: "gentle",
    recurrence: "daily",
  },
];

export default function OnboardingPage() {
  const router = useRouter();
  const { profile, refreshAll } = useNiva();

  const [step, setStep] = useState(0);
  const [displayName, setDisplayName] = useState("Friend");
  const [timezone, setTimezone] = useState("UTC");
  const [wakeTime, setWakeTime] = useState("08:00");
  const [sleepTime, setSleepTime] = useState("23:00");
  const [dailyRoutine, setDailyRoutine] = useState("");
  const [starterHabits, setStarterHabits] = useState<StarterHabit[]>(SUGGESTED_HABITS);
  const [newHabitName, setNewHabitName] = useState("");
  const [frequency, setFrequency] = useState<"minimal" | "gentle" | "structured">("gentle");
  const [skippedSections, setSkippedSections] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // IMPORTANT: Every external communication feature defaults to OFF
  const [channels, setChannels] = useState({
    inAppEnabled: false,
    browserEnabled: false,
    emailRemindersEnabled: false,
    aiEmailsEnabled: false,
    voiceMessagesEnabled: false,
    automatedCallsEnabled: false,
    morningCheckinEnabled: false,
    eveningCheckinEnabled: false,
    weeklySummaryEnabled: false,
  });

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || "Friend");
      setWakeTime(profile.wakeTime || "08:00");
      setSleepTime(profile.sleepTime || "23:00");
      setDailyRoutine(profile.dailyRoutine || "");
    }
    try {
      const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detected) setTimezone(detected);
    } catch {
      // Keep UTC
    }
  }, [profile]);

  const steps = [
    { key: "basics", title: "Let's get to know your rhythm", optional: false },
    { key: "routine", title: "What does a typical day look like?", optional: true },
    { key: "habits", title: "Pick a few gentle starter habits", optional: true },
    { key: "channels", title: "Communication & explicit consent", optional: true },
  ];

  function addCustomHabit() {
    if (!newHabitName.trim()) return;
    setStarterHabits((prev) => [
      ...prev,
      {
        name: newHabitName.trim(),
        category: "Morning Care",
        scheduledTime: "09:30",
        estimatedDurationMin: 10,
        priority: "gentle",
        recurrence: "daily",
      },
    ]);
    setNewHabitName("");
  }

  function skipStep(sectionKey: string) {
    setSkippedSections((prev) => [...new Set([...prev, sectionKey])]);
    if (step < steps.length - 1) {
      setStep((s) => s + 1);
    } else {
      finishOnboarding(true);
    }
  }

  async function finishOnboarding(skipRemaining = false) {
    setSaving(true);
    try {
      const skipped = skipRemaining
        ? [...new Set([...skippedSections, steps[step].key])]
        : skippedSections;
      const includeHabits = !skipped.includes("habits");

      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName,
          timezone,
          wakeTime,
          sleepTime,
          dailyRoutine: skipped.includes("routine") ? "" : dailyRoutine,
          starterHabits: includeHabits ? starterHabits : [],
          frequency,
          channels,
          skippedSections: skipped,
        }),
      });
      if (res.ok) {
        await refreshAll();
        router.push("/");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell hideChrome>
      <div className="min-h-screen bg-[#F5E9E7] py-8 px-4 flex flex-col items-center justify-center">
        <div className="w-full max-w-2xl space-y-6">
          <div className="flex items-center justify-between">
            <NivaWordmark />
            <span className="text-xs font-medium text-[#858585]">
              Step {step + 1} of {steps.length}
            </span>
          </div>

          {/* Gentle progress bar */}
          <div className="h-2 w-full rounded-full bg-[#E8D8CC] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#A8B8A0] transition-all duration-300"
              style={{ width: `${((step + 1) / steps.length) * 100}%` }}
            />
          </div>

          <div className="niva-card p-6 sm:p-8 space-y-6">
            <div className="flex items-center gap-4">
              <NivaMascot size={52} mood="encouraging" />
              <div>
                <h1 className="font-editorial text-2xl sm:text-3xl font-medium text-[#343434]">
                  {steps[step].title}
                </h1>
                <p className="text-xs text-[#858585] mt-1">
                  You can update or change any of this later in Settings.
                </p>
              </div>
            </div>

            {step === 0 && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#343434] mb-1.5">
                    Display name
                  </label>
                  <input
                    type="text"
                    className="niva-input"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#343434] mb-1.5">
                    Time zone
                  </label>
                  <input
                    type="text"
                    className="niva-input"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#343434] mb-1.5">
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
                    <label className="block text-xs font-medium text-[#343434] mb-1.5">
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
              </div>
            )}

            {step === 1 && (
              <div className="space-y-4">
                <label className="block text-xs font-medium text-[#343434]">
                  Tell NIVA a little about your usual daily flow (optional)
                </label>
                <textarea
                  rows={4}
                  className="niva-input"
                  placeholder="e.g., Slow mornings with coffee, classes or deep work between 10am and 2pm, energy dips around 3pm..."
                  value={dailyRoutine}
                  onChange={(e) => setDailyRoutine(e.target.value)}
                />
                <div>
                  <label className="block text-xs font-medium text-[#343434] mb-2">
                    Preferred reminder pace
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {(
                      [
                        ["minimal", "Minimal", "Only key anchors"],
                        ["gentle", "Gentle", "Soft nudges when helpful"],
                        ["structured", "Structured", "Clear check-ins & cues"],
                      ] as const
                    ).map(([val, title, desc]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setFrequency(val)}
                        className={`rounded-2xl border p-3 text-left transition cursor-pointer ${
                          frequency === val
                            ? "border-[#D9A6AA] bg-[#ECC5C6]/35"
                            : "border-[#E8D8CC] bg-white hover:bg-[#F5E9E7]"
                        }`}
                      >
                        <p className="text-sm font-semibold text-[#343434]">{title}</p>
                        <p className="text-xs text-[#858585] mt-0.5">{desc}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <p className="text-xs text-[#858585]">
                  Keep only what feels realistic today. Starting small makes showing up much easier.
                </p>
                <div className="space-y-2.5">
                  {starterHabits.map((h, idx) => (
                    <div
                      key={`${h.name}-${idx}`}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#E8D8CC] bg-[#F5E9E7]/45 px-4 py-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-[#343434]">{h.name}</p>
                        <p className="text-xs text-[#858585]">
                          {h.category} • {h.scheduledTime} • {h.estimatedDurationMin} min
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setStarterHabits((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Remove ${h.name}`}
                        className="rounded-xl p-1.5 text-[#858585] hover:bg-white hover:text-[#343434] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    className="niva-input"
                    placeholder="Add another habit (e.g., Pack bag at night)"
                    value={newHabitName}
                    onChange={(e) => setNewHabitName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addCustomHabit();
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={addCustomHabit}
                    className="rounded-2xl bg-[#E8D8CC] px-4 py-2 text-sm font-medium text-[#343434] hover:bg-[#d9c4b4] flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" /> Add
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <div className="rounded-2xl bg-[#A8B8A0]/20 border border-[#A8B8A0]/50 p-3.5 flex items-start gap-3">
                  <ShieldCheck className="h-5 w-5 text-[#343434] shrink-0 mt-0.5" />
                  <p className="text-xs text-[#343434] leading-relaxed">
                    <strong>Every external channel starts OFF by default.</strong> Enable only what
                    genuinely helps you. You can change or pause everything with one click at any
                    time.
                  </p>
                </div>

                <div className="space-y-2.5 max-h-[45vh] overflow-y-auto pr-1">
                  {NOTIFICATION_CHANNELS.map((ch) => {
                    const enabled = channels[ch.prefField];
                    return (
                      <label
                        key={ch.key}
                        className={`flex items-start justify-between gap-4 rounded-2xl border p-3.5 cursor-pointer transition ${
                          enabled
                            ? "border-[#D9A6AA] bg-[#ECC5C6]/25"
                            : "border-[#E8D8CC] bg-white"
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-[#343434]">
                              {ch.label}
                            </span>
                            {ch.isExternal && (
                              <span className="rounded-full bg-[#F5E9E7] px-2 py-0.5 text-[10px] text-[#858585]">
                                External • Default OFF
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#858585] leading-relaxed">
                            {ch.consentExplanation}
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={(e) =>
                            setChannels((prev) => ({
                              ...prev,
                              [ch.prefField]: e.target.checked,
                            }))
                          }
                          className="mt-1 h-5 w-5 accent-[#D9A6AA] shrink-0 cursor-pointer"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Footer Navigation */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E8D8CC]">
              <div>
                {step > 0 && (
                  <button
                    type="button"
                    onClick={() => setStep((s) => s - 1)}
                    className="inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-sm text-[#858585] hover:bg-[#F5E9E7] hover:text-[#343434] cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" /> Back
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                {steps[step].optional && (
                  <button
                    type="button"
                    onClick={() => skipStep(steps[step].key)}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-2xl border border-[#E8D8CC] px-4 py-2 text-sm text-[#858585] hover:bg-[#F5E9E7] hover:text-[#343434] cursor-pointer"
                  >
                    <SkipForward className="h-4 w-4" /> Skip
                  </button>
                )}

                {step < steps.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setStep((s) => s + 1)}
                    className="inline-flex items-center gap-1.5 rounded-2xl bg-[#D9A6AA] hover:bg-[#cc959a] px-5 py-2.5 text-sm font-semibold text-[#343434] cursor-pointer"
                  >
                    Continue <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => finishOnboarding(false)}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-2xl bg-[#A8B8A0] hover:bg-[#97a88f] px-5 py-2.5 text-sm font-semibold text-[#343434] cursor-pointer disabled:opacity-60"
                  >
                    <Check className="h-4 w-4" />{" "}
                    {saving ? "Saving..." : "Enter NIVA"}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
