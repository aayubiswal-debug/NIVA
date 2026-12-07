import { NextResponse } from "next/server";
import { getCurrentAuthUser, getRepository } from "@/lib/db";
import { getIntegrationStatus } from "@/lib/integrations/status";

export async function GET() {
  const user = await getCurrentAuthUser();
  const integrations = getIntegrationStatus();

  if (!user) {
    return NextResponse.json({ authenticated: false, user: null, integrations });
  }

  const repo = getRepository();
  const profile = await repo.ensureProfile(user.userId, user.email);
  const preferences = await repo.getNotificationPreferences(user.userId);

  return NextResponse.json({
    authenticated: true,
    user,
    profile,
    preferences,
    integrations,
  });
}
