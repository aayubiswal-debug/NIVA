"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Check, Eye, EyeOff, Pause, Play, Sparkles } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { NivaMascot } from "@/components/NivaBrand";
import { useNiva } from "@/components/NivaProvider";
import { isHabitScheduledOnDate, isScheduleBlockOnDate } from "@/lib/date-utils";

function FocusWorkspace() {
  const searchParams = useSearchParams();
  const { habits, habitLogs, scheduleBlocks, todayDate, setHabitStatus, updateBlockStatus } =
    useNiva();

  const initialTitle = searchParams.get("title") || "";
  const initialDuration = Number(searchParams.get("duration")) || 15;

  const openItems = useMemo(() => {
    const hItems = habits
      .filter((h) => isHabitScheduledOnDate(h, todayDate))
      .filter((h) => {
        const log = habitLogs.find((l) => l.habitId === h.id && l.logDate === todayDate);
        return !log || log.status === "pending" || log.status === "rescheduled";
      })
      .map((h) => ({
        key: `habit:${h.id}`,
        kind: "habit" as const,
        id: h.id,
        title: h.name,
        description: h.description || `${h.category} • Scheduled around ${h.scheduledTime}`,
        durationMin: h.estimatedDurationMin,
      }));

    const bItems = scheduleBlocks
      .filter((b) => isScheduleBlockOnDate(b, todayDate))
      .filter((b) => b.status === "pending" || b.status === "in_progress" || b.status === "rescheduled")
      .map((b) => ({
        key: `block:${b.id}`,
        kind: "block" as const,
        id: b.id,
        title: b.title,
        description: b.description || `${b.blockType} • ${b.startTime}`,
        durationMin: b.durationMin,
      }));

    return [...bItems, ...hItems];
  }, [habits, habitLogs, scheduleBlocks, todayDate]);

  const [selectedKey, setSelectedKey] = useState<string>("");
  const [customTitle, setCustomTitle] = useState(initialTitle);
  const customDescription = "You only have to begin. Even a tiny step counts.";
  const [durationMin, setDurationMin] = useState(initialDuration);
  const [fiveMinMode, setFiveMinMode] = useState(false);
  const [showTimer, setShowTimer] = useState(true);
  const [running, setRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(initialDuration * 60);
  const [completedBanner, setCompletedBanner] = useState(false);

  const selectedItem = openItems.find((i) => i.key === selectedKey) || null;
  const activeTitle = selectedItem?.title || customTitle || openItems[0]?.title || "One small step";
  const activeDesc =
    selectedItem?.description ||
    (customTitle ? customDescription : openItems[0]?.description) ||
    "Take a calm breath. Pick the tiniest first action.";

  useEffect(() => {
    if (!selectedKey && !initialTitle && openItems.length > 0) {
      setSelectedKey(openItems[0].key);
      setDurationMin(openItems[0].durationMin);
      setSecondsLeft(openItems[0].durationMin * 60);
    }
  }, [openItems, selectedKey, initialTitle]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  function activateFiveMinuteStart() {
    setFiveMinMode(true);
    setDurationMin(5);
    setSecondsLeft(5 * 60);
    setRunning(true);
    setCompletedBanner(false);
  }

  function selectTask(key: string) {
    setSelectedKey(key);
    const found = openItems.find((i) => i.key === key);
    if (found) {
      setFiveMinMode(false);
      setDurationMin(found.durationMin);
      setSecondsLeft(found.durationMin * 60);
      setRunning(false);
      setCompletedBanner(false);
    }
  }

  async function handleComplete() {
    setRunning(false);
    const target = selectedItem || (!customTitle ? openItems[0] : null);
    if (target) {
      if (target.kind === "habit") {
        await setHabitStatus(target.id, todayDate, "completed");
      } else {
        await updateBlockStatus(target.id, "completed");
      }
    }
    setCompletedBanner(true);
  }

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");

  return (
    <AppShell hideChrome={running}>
      <div className={`mx-auto max-w-2xl space-y-6 ${running ? "py-10 px-4" : ""}`}>
        <div className="flex items-center justify-between">
          <Link
            href="/"
            onClick={() => setRunning(false)}
            className="inline-flex items-center gap-1.5 text-sm text-[#858585] hover:text-[#343434]"
          >
            <ArrowLeft className="h-4 w-4" /> Back to dashboard
          </Link>
          <button
            type="button"
            onClick={() => setShowTimer((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E8D8CC] bg-white px-3.5 py-1.5 text-xs text-[#858585] hover:text-[#343434] cursor-pointer"
          >
            {showTimer ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showTimer ? "Hide countdown" : "Show countdown"}
          </button>
        </div>

        {/* Task selector hidden while running to reduce distractions */}
        {!running && (
          <div className="niva-soft-card p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#858585] mb-1">
                  Pick from today&apos;s open items
                </label>
                <select
                  className="niva-input"
                  value={selectedKey}
                  onChange={(e) => selectTask(e.target.value)}
                >
                  <option value="">Custom focus task</option>
                  {openItems.map((item) => (
                    <option key={item.key} value={item.key}>
                      {item.title} ({item.durationMin}m)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#858585] mb-1">
                  Or type one active task
                </label>
                <input
                  type="text"
                  className="niva-input"
                  placeholder="e.g., Write opening paragraph"
                  value={customTitle}
                  onChange={(e) => {
                    setSelectedKey("");
                    setCustomTitle(e.target.value);
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Main Focus Card */}
        <div className="niva-card p-8 sm:p-10 text-center space-y-6">
          <div className="flex justify-center">
            <NivaMascot size={60} mood={completedBanner ? "encouraging" : "focus"} />
          </div>

          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECC5C6]/55 px-3.5 py-1 text-xs font-medium text-[#343434]">
              <Sparkles className="h-3.5 w-3.5" />
              {fiveMinMode
                ? "5-Minute Gentle Start"
                : `Estimated ${durationMin} minutes`}
            </span>
            <h1 className="font-editorial text-3xl sm:text-4xl font-medium text-[#343434]">
              {activeTitle}
            </h1>
            <p className="text-sm text-[#858585] max-w-md mx-auto">{activeDesc}</p>
          </div>

          {showTimer && (
            <div className="py-2">
              <div className="font-editorial text-5xl sm:text-6xl font-medium tracking-tight text-[#343434]">
                {mins}:{secs}
              </div>
              <p className="text-xs text-[#858585] mt-2">
                {fiveMinMode
                  ? "Only 5 minutes to lower the barrier — stop or continue freely when it chimes."
                  : "Optional timer. Pause or finish anytime."}
              </p>
            </div>
          )}

          {completedBanner && (
            <div className="rounded-2xl bg-[#A8B8A0]/25 border border-[#A8B8A0] p-4 text-sm text-[#343434]">
              Lovely work showing up for yourself. Take a breath before deciding what&apos;s next.
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {!running ? (
              <button
                type="button"
                onClick={() => {
                  setCompletedBanner(false);
                  if (secondsLeft === 0) setSecondsLeft(durationMin * 60);
                  setRunning(true);
                }}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#D9A6AA] hover:bg-[#cc959a] px-6 py-3 text-sm font-semibold text-[#343434] cursor-pointer"
              >
                <Play className="h-4 w-4" /> Start
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setRunning(false)}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#E8D8CC] hover:bg-[#dac5b4] px-6 py-3 text-sm font-semibold text-[#343434] cursor-pointer"
              >
                <Pause className="h-4 w-4" /> Pause
              </button>
            )}

            <button
              type="button"
              onClick={activateFiveMinuteStart}
              className="inline-flex items-center gap-2 rounded-2xl border border-[#E8D8CC] bg-[#F5E9E7]/80 hover:bg-[#ECC5C6]/40 px-5 py-3 text-sm font-medium text-[#343434] cursor-pointer"
            >
              5-minute starting mode
            </button>

            <button
              type="button"
              onClick={handleComplete}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#A8B8A0] hover:bg-[#97a88f] px-6 py-3 text-sm font-semibold text-[#343434] cursor-pointer"
            >
              <Check className="h-4 w-4" /> Complete
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export default function FocusPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F5E9E7]" />}>
      <FocusWorkspace />
    </Suspense>
  );
}
