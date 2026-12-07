import { NextRequest, NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api-helpers";
import { getRepository, requireAuthUser } from "@/lib/db";
import { habitUpdateSchema } from "@/lib/validation";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthUser();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = habitUpdateSchema.parse(body);
    const repo = getRepository();
    const habit = await repo.updateHabit(user.userId, id, parsed);
    if (!habit) return jsonError("Habit not found", 404);
    return NextResponse.json({ habit });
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
    const deleted = await repo.deleteHabit(user.userId, id);
    if (!deleted) return jsonError("Habit not found", 404);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
