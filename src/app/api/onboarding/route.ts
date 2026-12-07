import { NextRequest, NextResponse } from "next/server";
import { handleRouteError } from "@/lib/api-helpers";
import { NOTIFICATION_CHANNELS } from "@/lib/constants";
import { getRepository, requireAuthUser } from "@/lib/db";
import { onboardingSubmitSchema } from "@/lib/validation";

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuthUser();
    const repo = getRepository();
    const body = await req.json();
    const parsed = onboardingSubmitSchema.parse(body);

    await repo.ensureProfile(user.userId, user.email);
    const profile = await repo.updateProfile(user.userId, {
      displayName: parsed.displayName,
      timezone: parsed.timezone,
      wakeTime: parsed.wakeTime,
      sleepTime: parsed.sleepTime,
      dailyRoutine: parsed.dailyRoutine,
      onboardingCompleted: true,
      onboardingSkippedSections: parsed.skippedSections ?? [],
    });

    const prefsPatch: Record<string, unknown> = {};
    if (parsed.frequency) prefsPatch.frequency = parsed.frequency;

    if (parsed.channels) {
      for (const def of NOTIFICATION_CHANNELS) {
        const val = parsed.channels[def.prefField];
        if (typeof val === "boolean") {
          prefsPatch[def.prefField] = val;
          if (val) {
            await repo.addConsentLog(user.userId, {
              channel: def.key,
              granted: true,
              explanationShown: def.consentExplanation,
            });
          }
        }
      }
    }

    const preferences = await repo.updateNotificationPreferences(user.userId, prefsPatch);

    if (parsed.starterHabits && parsed.starterHabits.length > 0) {
      const existingHabits = await repo.listHabits(user.userId);
      const existingNames = new Set(existingHabits.map((h) => h.name.toLowerCase()));
      for (const h of parsed.starterHabits) {
        if (!existingNames.has(h.name.toLowerCase())) {
          await repo.createHabit(user.userId, {
            name: h.name,
            description: "",
            category: h.category || "Morning Care",
            scheduledTime: h.scheduledTime || "09:00",
            estimatedDurationMin: h.estimatedDurationMin || 15,
            priority: h.priority || "gentle",
            recurrence: h.recurrence || "daily",
            customDays: [],
            notes: "",
            reminderEnabled: Boolean(parsed.channels?.inAppEnabled),
            reminderMinutesBefore: 10,
          });
        }
      }
    }

    return NextResponse.json({ profile, preferences });
  } catch (err) {
    return handleRouteError(err);
  }
}
