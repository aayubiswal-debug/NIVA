import { NextRequest, NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api-helpers";
import { getRepository, requireAuthUser } from "@/lib/db";
import { scheduleBlockUpdateSchema } from "@/lib/validation";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthUser();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = scheduleBlockUpdateSchema.parse(body);
    const repo = getRepository();
    const block = await repo.updateScheduleBlock(user.userId, id, parsed);
    if (!block) return jsonError("Schedule block not found", 404);
    return NextResponse.json({ block });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthUser();
    const { id } = await context.params;
    const repo = getRepository();
    const deleted = await repo.deleteScheduleBlock(user.userId, id);
    if (!deleted) return jsonError("Schedule block not found", 404);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
