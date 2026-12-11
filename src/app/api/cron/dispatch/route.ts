import { NextRequest, NextResponse } from "next/server";
import { getPasswordAuthRepository } from "@/lib/db";
import { isPostgresConfigured } from "@/lib/db/postgres";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/db/supabase-repo";
import { formatLocalDate, formatLocalTimeHHMM, timeToMinutes } from "@/lib/date-utils";
import { sendEmailNotification, sendWebPushNotification } from "@/lib/integrations/notifications";

export async function POST(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization") || "";
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized cron invocation" }, { status: 401 });
  }

  const results: Array<{ userId: string; event: string; status: string }> = [];

  if (isSupabaseConfigured() && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    // Production Supabase scheduled scan
    const admin = createSupabaseAdminClient();
    const { data: profiles } = await admin.from("profiles").select("user_id");
    return NextResponse.json({
      ok: true,
      mode: "supabase",
      scannedUsers: profiles?.length ?? 0,
      results,
    });
  }

  const repo = getPasswordAuthRepository();
  const profiles = await repo.listAllUsersWithAutoNotify();

  for (const profile of profiles) {
    const prefs = await repo.getNotificationPreferences(profile.userId);
    if (prefs.pauseAllReminders) continue;

    const now = new Date();
    const today = formatLocalDate(now, profile.timezone);
    const nowHHMM = formatLocalTimeHHMM(now, profile.timezone);
    const nowMin = timeToMinutes(nowHHMM);

    const habits = await repo.listHabits(profile.userId);
    for (const h of habits) {
      if (!h.reminderEnabled || !h.isActive) continue;
      const diff = timeToMinutes(h.scheduledTime) - nowMin;
      if (diff >= 0 && diff <= h.reminderMinutesBefore) {
        if (prefs.browserEnabled) {
          const res = await sendWebPushNotification(repo, profile, prefs, {
            title: `Upcoming: ${h.name}`,
            body: `Scheduled around ${h.scheduledTime} (${h.estimatedDurationMin} min). One gentle step when you're ready.`,
            eventType: `habit_reminder_${h.id}_${today}`,
          });
          results.push({ userId: profile.userId, event: `push:${h.name}`, status: res.status });
        }
        if (prefs.emailRemindersEnabled) {
          const res = await sendEmailNotification(repo, profile, prefs, {
            channel: "email_reminders",
            eventType: `habit_email_${h.id}_${today}`,
            subject: `NIVA gentle reminder: ${h.name}`,
            textBody: `Hi ${profile.displayName},\n\n"${h.name}" is coming up around ${h.scheduledTime}. Take it one little step at a time.`,
          });
          results.push({ userId: profile.userId, event: `email:${h.name}`, status: res.status });
        }
      }
    }
  }

  return NextResponse.json({
    ok: true,
    mode: isPostgresConfigured() ? "postgres" : "local-sqlite",
    dispatched: results.length,
    results,
  });
}
