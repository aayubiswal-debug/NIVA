import type { Habit, ScheduleBlock } from "./types";

export function formatLocalDate(date: Date = new Date(), timeZone?: string): string {
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone || undefined,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    return formatter.format(date);
  } catch {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
}

export function formatLocalTimeHHMM(date: Date = new Date(), timeZone?: string): string {
  try {
    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: timeZone || undefined,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const parts = formatter.format(date);
    return parts.startsWith("24:") ? `00:${parts.slice(3)}` : parts;
  } catch {
    return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  }
}

export function getTimeGreeting(date: Date = new Date(), timeZone?: string): string {
  const hhmm = formatLocalTimeHHMM(date, timeZone);
  const hour = Number.parseInt(hhmm.slice(0, 2), 10);
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((n) => Number.parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function isWithinQuietHours(
  nowHHMM: string,
  quietStart: string,
  quietEnd: string
): boolean {
  const now = timeToMinutes(nowHHMM);
  const start = timeToMinutes(quietStart);
  const end = timeToMinutes(quietEnd);
  if (start === end) return false;
  if (start < end) {
    return now >= start && now < end;
  }
  // Overnight quiet hours e.g. 22:00 -> 08:00
  return now >= start || now < end;
}

export function getDayOfWeekFromDateStr(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function isHabitScheduledOnDate(habit: Habit, dateStr: string): boolean {
  if (!habit.isActive) return false;
  const dow = getDayOfWeekFromDateStr(dateStr);
  switch (habit.recurrence) {
    case "daily":
      return true;
    case "weekdays":
      return dow >= 1 && dow <= 5;
    case "weekends":
      return dow === 0 || dow === 6;
    case "custom":
      return habit.customDays.includes(dow);
    default:
      return true;
  }
}

export function isScheduleBlockOnDate(block: ScheduleBlock, dateStr: string): boolean {
  if (block.blockDate === dateStr) return true;
  if (block.blockDate > dateStr) return false;
  const dow = getDayOfWeekFromDateStr(dateStr);
  switch (block.recurrence) {
    case "daily":
      return true;
    case "weekdays":
      return dow >= 1 && dow <= 5;
    case "weekends":
      return dow === 0 || dow === 6;
    case "custom":
      return block.weekdayMask.includes(dow);
    case "once":
    default:
      return false;
  }
}

export type TimeAwarenessState = "upcoming" | "now" | "overdue" | "done";

export function getTimeAwarenessState(
  scheduledTime: string,
  durationMin: number,
  status: string,
  itemDate: string,
  todayDate: string,
  nowHHMM: string
): TimeAwarenessState {
  if (status === "completed" || status === "skipped") return "done";
  if (itemDate < todayDate) return "overdue";
  if (itemDate > todayDate) return "upcoming";

  const nowMin = timeToMinutes(nowHHMM);
  const startMin = timeToMinutes(scheduledTime);
  const endMin = startMin + durationMin;

  if (nowMin >= startMin && nowMin <= endMin) return "now";
  if (nowMin > endMin) return "overdue";
  return "upcoming";
}

export function addDays(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

export function getMonthDays(year: number, monthIndex0: number): string[] {
  const days: string[] = [];
  const dt = new Date(Date.UTC(year, monthIndex0, 1));
  while (dt.getUTCMonth() === monthIndex0) {
    days.push(dt.toISOString().slice(0, 10));
    dt.setUTCDate(dt.getUTCDate() + 1);
  }
  return days;
}

export function formatReadableTime(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number.parseInt(hStr, 10);
  const m = Number.parseInt(mStr, 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const period = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${period}`;
}
