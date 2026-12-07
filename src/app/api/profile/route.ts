import { NextRequest, NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api-helpers";
import { clearLocalSessionCookie } from "@/lib/auth/session";
import { getRepository, requireAuthUser } from "@/lib/db";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/db/supabase-repo";
import { profileUpdateSchema } from "@/lib/validation";

export async function GET() {
  try {
    const user = await requireAuthUser();
    const repo = getRepository();
    const profile = await repo.ensureProfile(user.userId, user.email);
    return NextResponse.json({ profile });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireAuthUser();
    const repo = getRepository();
    const body = await req.json();
    const parsed = profileUpdateSchema.parse(body);

    const before = await repo.ensureProfile(user.userId, user.email);
    const profile = await repo.updateProfile(user.userId, parsed);

    if (
      parsed.shareJournalWithAi !== undefined &&
      parsed.shareJournalWithAi !== before.shareJournalWithAi
    ) {
      await repo.addConsentLog(user.userId, {
        channel: "ai_journal_access",
        granted: parsed.shareJournalWithAi,
        explanationShown:
          "Journal entries remain strictly private unless you explicitly allow NIVA AI to read recent reflections.",
      });
    }

    return NextResponse.json({ profile });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireAuthUser();
    const body = (await req.json().catch(() => ({}))) as { confirmText?: string };
    if (body.confirmText !== "DELETE") {
      return jsonError('Please type "DELETE" to permanently remove your account and data.', 400);
    }

    const repo = getRepository();
    await repo.deleteAccount(user.userId);
    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      await supabase.auth.signOut();
    }
    await clearLocalSessionCookie();
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
