import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleRouteError } from "@/lib/api-helpers";
import { getRepository, requireAuthUser } from "@/lib/db";
import { scheduleBlockCreateSchema } from "@/lib/validation";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuthUser();
    const startDate = req.nextUrl.searchParams.get("startDate") || undefined;
    const endDate = req.nextUrl.searchParams.get("endDate") || undefined;
    const repo = getRepository();
    const blocks = await repo.listScheduleBlocks(user.userId, startDate, endDate);
    return NextResponse.json({ blocks });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuthUser();
    const body = await req.json();
    const parsed = scheduleBlockCreateSchema.parse(body);
    const repo = getRepository();
    const block = await repo.createScheduleBlock(user.userId, parsed);
    return NextResponse.json({ block }, { status: 201 });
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
    const body = await req.json();
    const { orderedIds } = reorderSchema.parse(body);
    const repo = getRepository();
    await repo.reorderScheduleBlocks(user.userId, orderedIds);
    const blocks = await repo.listScheduleBlocks(user.userId);
    return NextResponse.json({ blocks });
  } catch (err) {
    return handleRouteError(err);
  }
}
