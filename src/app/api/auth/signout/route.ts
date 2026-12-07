import { NextResponse } from "next/server";
import { clearLocalSessionCookie } from "@/lib/auth/session";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/db/supabase-repo";

export async function POST() {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  await clearLocalSessionCookie();
  return NextResponse.json({ ok: true });
}
