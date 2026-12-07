import { NextRequest, NextResponse } from "next/server";
import { handleRouteError } from "@/lib/api-helpers";
import { getRepository, requireAuthUser } from "@/lib/db";
import { habitLogUpsertSchema } from "@/lib/validation";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuthUser();
    const startDate = req.nextUrl.searchParams.get("startDate") || undefined;
    const endDate = req.nextUrl.searchParams.get("endDate") || undefined;
    const repo = getRepository();
    const logs = await repo.listHabitLogs(user.userId, startDate, endDate);
    return NextResponse.json({ logs });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuthUser();
    const body = await req.json();
    const parsed = habitLogUpsertSchema.parse(body);
    const repo = getRepository();
    const log = await repo.upsertHabitLog(user.userId, parsed);
    return NextResponse.json({ log });
  } catch (err) {
    return handleRouteError(err);
  }
}
