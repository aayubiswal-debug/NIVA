import { NextRequest, NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api-helpers";
import { setLocalSessionCookie } from "@/lib/auth/session";
import { LocalSqliteRepository } from "@/lib/db/sqlite";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/db/supabase-repo";
import { signUpSchema } from "@/lib/validation";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = signUpSchema.parse(body);

    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      const { data, error } = await supabase.auth.signUp({
        email: parsed.email,
        password: parsed.password,
        options: {
          data: { display_name: parsed.displayName || "" },
        },
      });
      if (error || !data.user) {
        return jsonError(error?.message || "Could not create account", 400);
      }
      if (data.session) {
        const { SupabaseRepository } = await import("@/lib/db/supabase-repo");
        const repo = new SupabaseRepository();
        await repo.ensureProfile(data.user.id, parsed.email, parsed.displayName);
      }
      return NextResponse.json({
        user: { userId: data.user.id, email: parsed.email },
        requiresEmailConfirmation: !data.session,
      });
    }

    const repo = new LocalSqliteRepository();
    const user = await repo.createUser(parsed.email, parsed.password, parsed.displayName);
    await setLocalSessionCookie(user.userId, user.email);
    const profile = await repo.getProfile(user.userId);
    return NextResponse.json({ user, profile }, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
