import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleRouteError } from "@/lib/api-helpers";
import { formatLocalDate } from "@/lib/date-utils";
import { getRepository, requireAuthUser } from "@/lib/db";

const applyProposalSchema = z.object({
  kind: z.enum([
    "create_schedule_block",
    "reschedule_block",
    "create_habit",
    "break_down_steps",
  ]),
  payload: z.record(z.unknown()),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuthUser();
    const repo = getRepository();
    const body = await req.json();
    const parsed = applyProposalSchema.parse(body);
    const profile = await repo.ensureProfile(user.userId, user.email);
    const today = formatLocalDate(new Date(), profile.timezone);

    const p = parsed.payload;

    if (parsed.kind === "create_schedule_block") {
      const block = await repo.createScheduleBlock(user.userId, {
        title: String(p.title || "Gentle step"),
        description: String(p.description || ""),
        blockDate: typeof p.blockDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.blockDate) ? p.blockDate : today,
        startTime: typeof p.startTime === "string" && /^\d{2}:\d{2}$/.test(p.startTime) ? p.startTime : "10:00",
        durationMin: typeof p.durationMin === "number" ? Math.min(480, Math.max(5, p.durationMin)) : 15,
        blockType:
          p.blockType === "break" || p.blockType === "habit" || p.blockType === "routine"
            ? p.blockType
            : "task",
        habitId: null,
        recurrence: "once",
        weekdayMask: [],
        status: "pending",
      });
      return NextResponse.json({ applied: true, block });
    }

    if (parsed.kind === "reschedule_block" && typeof p.blockId === "string") {
      const updated = await repo.updateScheduleBlock(user.userId, p.blockId, {
        startTime: typeof p.startTime === "string" && /^\d{2}:\d{2}$/.test(p.startTime) ? p.startTime : undefined,
        blockDate: typeof p.blockDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.blockDate) ? p.blockDate : undefined,
        status: "rescheduled",
      });
      return NextResponse.json({ applied: Boolean(updated), block: updated });
    }

    if (parsed.kind === "create_habit") {
      const habit = await repo.createHabit(user.userId, {
        name: String(p.title || p.name || "New gentle habit"),
        description: String(p.description || ""),
        category: String(p.category || "Focus & Study"),
        scheduledTime: typeof p.startTime === "string" && /^\d{2}:\d{2}$/.test(p.startTime) ? p.startTime : "09:00",
        estimatedDurationMin: typeof p.durationMin === "number" ? Math.min(480, Math.max(1, p.durationMin)) : 10,
        priority: "gentle",
        recurrence: "daily",
        customDays: [],
        notes: "",
        reminderEnabled: false,
        reminderMinutesBefore: 10,
      });
      return NextResponse.json({ applied: true, habit });
    }

    if (parsed.kind === "break_down_steps") {
      const steps = Array.isArray(p.steps) ? p.steps.map(String) : [];
      const createdBlocks = [];
      let baseMinutes = 10 * 60;
      if (typeof p.startTime === "string" && /^\d{2}:\d{2}$/.test(p.startTime)) {
        const [hh, mm] = p.startTime.split(":").map(Number);
        baseMinutes = hh * 60 + mm;
      }
      for (let i = 0; i < Math.min(steps.length, 5); i++) {
        const mins = baseMinutes + i * 10;
        const hh = String(Math.floor(mins / 60) % 24).padStart(2, "0");
        const mm = String(mins % 60).padStart(2, "0");
        const block = await repo.createScheduleBlock(user.userId, {
          title: steps[i],
          description: String(p.title || "Small starting step"),
          blockDate: today,
          startTime: `${hh}:${mm}`,
          durationMin: 10,
          blockType: "task",
          habitId: null,
          recurrence: "once",
          weekdayMask: [],
          status: "pending",
        });
        createdBlocks.push(block);
      }
      return NextResponse.json({ applied: true, blocks: createdBlocks });
    }

    return NextResponse.json({ applied: false });
  } catch (err) {
    return handleRouteError(err);
  }
}
