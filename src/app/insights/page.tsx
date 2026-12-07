"use client";

import React, { useMemo } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/AppShell";
import { useNiva } from "@/components/NivaProvider";
import { addDays, isHabitScheduledOnDate, isScheduleBlockOnDate } from "@/lib/date-utils";

export default function InsightsPage() {
  const { habits, habitLogs, scheduleBlocks, todayDate } = useNiva();

  const todayStats = useMemo(() => {
    const scheduledToday = habits.filter((h) => isHabitScheduledOnDate(h, todayDate));
    const blocksToday = scheduleBlocks.filter((b) => isScheduleBlockOnDate(b, todayDate));
    const total = scheduledToday.length + blocksToday.length;
    const completed =
      scheduledToday.filter(
        (h) =>
          habitLogs.find((l) => l.habitId === h.id && l.logDate === todayDate)?.status ===
          "completed"
      ).length + blocksToday.filter((b) => b.status === "completed").length;
    const pct = total === 0 ? 0 : Math.round((completed / total) * 100);
    return { total, completed, pct };
  }, [habits, habitLogs, scheduleBlocks, todayDate]);

  const weeklyData = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const dateStr = addDays(todayDate, i - 6);
      const scheduled = habits.filter((h) => isHabitScheduledOnDate(h, dateStr));
      const completed = scheduled.filter(
        (h) =>
          habitLogs.find((l) => l.habitId === h.id && l.logDate === dateStr)?.status ===
          "completed"
      ).length;
      const pct = scheduled.length === 0 ? 0 : Math.round((completed / scheduled.length) * 100);
      return {
        day: dateStr.slice(5),
        completion: pct,
        completed,
      };
    });
  }, [habits, habitLogs, todayDate]);

  const monthlyTrendData = useMemo(() => {
    return Array.from({ length: 4 }, (_, weekIdx) => {
      const endOffset = -(3 - weekIdx) * 7;
      let totalScheduled = 0;
      let totalDone = 0;
      for (let d = 0; d < 7; d++) {
        const dateStr = addDays(todayDate, endOffset - d);
        const scheduled = habits.filter((h) => isHabitScheduledOnDate(h, dateStr));
        totalScheduled += scheduled.length;
        totalDone += scheduled.filter(
          (h) =>
            habitLogs.find((l) => l.habitId === h.id && l.logDate === dateStr)?.status ===
            "completed"
        ).length;
      }
      return {
        week: `Week ${weekIdx + 1}`,
        rate: totalScheduled === 0 ? 0 : Math.round((totalDone / totalScheduled) * 100),
      };
    });
  }, [habits, habitLogs, todayDate]);

  const habitBreakdown = useMemo(() => {
    return habits.map((h) => {
      const logs = habitLogs.filter((l) => l.habitId === h.id);
      const completed = logs.filter((l) => l.status === "completed").length;
      const postponed = logs.filter(
        (l) => l.status === "rescheduled" || l.status === "skipped"
      ).length;
      const denom = completed + postponed;
      const rate = denom === 0 ? 0 : Math.round((completed / denom) * 100);
      return {
        id: h.id,
        name: h.name,
        completed,
        postponed,
        rate,
      };
    });
  }, [habits, habitLogs]);

  const scheduleAdherence = useMemo(() => {
    const pastOrToday = scheduleBlocks.filter((b) => b.blockDate <= todayDate);
    if (pastOrToday.length === 0) return 0;
    const completed = pastOrToday.filter((b) => b.status === "completed").length;
    return Math.round((completed / pastOrToday.length) * 100);
  }, [scheduleBlocks, todayDate]);

  const mostConsistent = [...habitBreakdown]
    .filter((h) => h.completed > 0)
    .sort((a, b) => b.rate - a.rate || b.completed - a.completed)
    .slice(0, 3);

  const frequentlyPostponed = [...habitBreakdown]
    .filter((h) => h.postponed > 0)
    .sort((a, b) => b.postponed - a.postponed)
    .slice(0, 3);

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="font-editorial text-3xl font-medium text-[#343434]">Insights</h1>
          <p className="text-sm text-[#858585] mt-1">
            Calm reflections on what supports you best — without streak pressure.
          </p>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="niva-card p-5">
            <p className="text-xs text-[#858585]">Today&apos;s completion</p>
            <p className="font-editorial text-3xl font-medium text-[#343434] mt-1">
              {todayStats.pct}%
            </p>
            <p className="text-xs text-[#858585] mt-1">
              {todayStats.completed} of {todayStats.total} items
            </p>
          </div>

          <div className="niva-card p-5">
            <p className="text-xs text-[#858585]">Schedule adherence</p>
            <p className="font-editorial text-3xl font-medium text-[#343434] mt-1">
              {scheduleAdherence}%
            </p>
            <p className="text-xs text-[#858585] mt-1">
              Across {scheduleBlocks.length} planned blocks
            </p>
          </div>

          <div className="niva-card p-5">
            <p className="text-xs text-[#858585]">Active gentle habits</p>
            <p className="font-editorial text-3xl font-medium text-[#343434] mt-1">
              {habits.length}
            </p>
            <p className="text-xs text-[#858585] mt-1">Paced to your routine</p>
          </div>
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="niva-card p-6 space-y-4">
            <h2 className="font-editorial text-xl font-medium text-[#343434]">
              Weekly consistency (%)
            </h2>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E8D8CC" />
                  <XAxis dataKey="day" stroke="#858585" fontSize={12} />
                  <YAxis domain={[0, 100]} stroke="#858585" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      borderColor: "#E8D8CC",
                      borderRadius: "1rem",
                    }}
                  />
                  <Bar dataKey="completion" fill="#A8B8A0" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="niva-card p-6 space-y-4">
            <h2 className="font-editorial text-xl font-medium text-[#343434]">
              Monthly rhythm trend (%)
            </h2>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyTrendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E8D8CC" />
                  <XAxis dataKey="week" stroke="#858585" fontSize={12} />
                  <YAxis domain={[0, 100]} stroke="#858585" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      borderColor: "#E8D8CC",
                      borderRadius: "1rem",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="rate"
                    stroke="#D9A6AA"
                    fill="#ECC5C6"
                    fillOpacity={0.6}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>

        {/* Habit-specific insights */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <section className="niva-card p-6 space-y-3">
            <h2 className="font-editorial text-xl font-medium text-[#343434]">
              Most consistently completed
            </h2>
            {mostConsistent.length === 0 ? (
              <p className="text-xs text-[#858585]">
                Complete a few habits over the week to see which routines stick naturally.
              </p>
            ) : (
              <div className="space-y-2.5">
                {mostConsistent.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-[#A8B8A0]/15 border border-[#A8B8A0]/40 p-3 flex items-center justify-between"
                  >
                    <span className="text-sm font-medium text-[#343434]">{item.name}</span>
                    <span className="text-xs font-semibold text-[#343434]">
                      {item.rate}% ({item.completed} done)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="niva-card p-6 space-y-3">
            <h2 className="font-editorial text-xl font-medium text-[#343434]">
              Frequently postponed or adjusted
            </h2>
            <p className="text-xs text-[#858585]">
              A signal to move these to an easier time or shrink the first step — never a failure.
            </p>
            {frequentlyPostponed.length === 0 ? (
              <p className="text-xs text-[#858585]">No postponed habits recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {frequentlyPostponed.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-[#ECC5C6]/25 border border-[#D9A6AA]/50 p-3 flex items-center justify-between"
                  >
                    <span className="text-sm font-medium text-[#343434]">{item.name}</span>
                    <span className="text-xs text-[#343434]">
                      Adjusted {item.postponed} time(s)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <p className="rounded-2xl bg-white/80 border border-[#E8D8CC] p-4 text-xs text-[#858585] text-center">
          NIVA analytics reflect personal routine patterns only and are never a medical or ADHD
          assessment.
        </p>
      </div>
    </AppShell>
  );
}
