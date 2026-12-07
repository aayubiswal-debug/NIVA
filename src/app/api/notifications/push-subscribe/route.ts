import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleRouteError } from "@/lib/api-helpers";
import { getRepository, requireAuthUser } from "@/lib/db";

const subscribeSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuthUser();
    const body = await req.json();
    const parsed = subscribeSchema.parse(body);
    const repo = getRepository();
    const subscription = await repo.upsertPushSubscription(user.userId, {
      endpoint: parsed.endpoint,
      p256dh: parsed.keys.p256dh,
      auth: parsed.keys.auth,
      userAgent: req.headers.get("user-agent") || "",
    });
    return NextResponse.json({ subscription });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireAuthUser();
    const body = (await req.json().catch(() => ({}))) as { endpoint?: string };
    if (body.endpoint) {
      const repo = getRepository();
      await repo.deletePushSubscription(user.userId, body.endpoint);
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
