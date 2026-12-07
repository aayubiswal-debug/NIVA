import { NextRequest, NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api-helpers";
import { setLocalSessionCookie } from "@/lib/auth/session";
import { LocalSqliteRepository } from "@/lib/db/sqlite";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/db/supabase-repo";
import { signInSchema } from "@/lib/validation";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = signInSchema.parse(body);

    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: parsed.email,
        password: parsed.password,
      });
      if (error || !data.user) {
        return jsonError(error?.message || "Invalid email or password", 401);
      }
      const { SupabaseRepository } = await import("@/lib/db/supabase-repo");
      const repo = new SupabaseRepository();
      const profile = await repo.ensureProfile(data.user.id, data.user.email || parsed.email);
      return NextResponse.json({
        user: { userId: data.user.id, email: data.user.email },
        profile,
      });
    }

    const repo = new LocalSqliteRepository();
    const user = await repo.verifyUserCredentials(parsed.email, parsed.password);
    if (!user) {
      return jsonError("Invalid email or password", 401);
    }
    await setLocalSessionCookie(user.userId, user.email);
    const profile = await repo.getProfile(user.userId);
    return NextResponse.json({ user, profile });
  } catch (err) {
    return handleRouteError(err);
  }
}
