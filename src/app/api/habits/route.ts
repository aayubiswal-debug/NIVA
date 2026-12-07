import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleRouteError } from "@/lib/api-helpers";
import { getRepository, requireAuthUser } from "@/lib/db";
import { habitCreateSchema } from "@/lib/validation";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuthUser();
    const repo = getRepository();
    const startDate = req.nextUrl.searchParams.get("startDate") || undefined;
    const endDate = req.nextUrl.searchParams.get("endDate") || undefined;

    const [habits, logs] = await Promise.all([
      repo.listHabits(user.userId),
      repo.listHabitLogs(user.userId, startDate, endDate),
    ]);
    return NextResponse.json({ habits, logs });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuthUser();
    const repo = getRepository();
    const body = await req.json();
    const parsed = habitCreateSchema.parse(body);
    const habit = await repo.createHabit(user.userId, parsed);
    return NextResponse.json({ habit }, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}

const reorderSchema = z.object({
  orderedIds: z.array(z.string().min(1)).min(1),
});

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireAuthUser();
    const repo = getRepository();
    const body = await req.json();
    const { orderedIds } = reorderSchema.parse(body);
    await repo.reorderHabits(user.userId, orderedIds);
    const habits = await repo.listHabits(user.userId);
    return NextResponse.json({ habits });
  } catch (err) {
    return handleRouteError(err);
  }
}
