import { NextRequest, NextResponse } from "next/server";
import { handleRouteError } from "@/lib/api-helpers";
import { getRepository, requireAuthUser } from "@/lib/db";
import { getIntegrationStatus } from "@/lib/integrations/status";
import { notificationPrefsUpdateSchema } from "@/lib/validation";

export async function GET() {
  try {
    const user = await requireAuthUser();
    const repo = getRepository();
    const [preferences, logs, consentLogs, pushSubscriptions] = await Promise.all([
      repo.getNotificationPreferences(user.userId),
      repo.listNotificationLogs(user.userId, 50),
      repo.getConsentLogs(user.userId),
      repo.listPushSubscriptions(user.userId),
    ]);
    return NextResponse.json({
      preferences,
      logs,
      consentLogs,
      pushSubscriptionCount: pushSubscriptions.length,
      integrations: getIntegrationStatus(),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireAuthUser();
    const body = await req.json();
    const parsed = notificationPrefsUpdateSchema.parse(body);
    const repo = getRepository();

    const { consentRecord, ...patch } = parsed;
    const preferences = await repo.updateNotificationPreferences(user.userId, patch);

    if (consentRecord) {
      await repo.addConsentLog(user.userId, consentRecord);
    }

    const consentLogs = await repo.getConsentLogs(user.userId);
    return NextResponse.json({ preferences, consentLogs });
  } catch (err) {
    return handleRouteError(err);
  }
}
