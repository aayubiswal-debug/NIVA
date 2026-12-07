import { getLocalSessionFromCookies } from "@/lib/auth/session";
import { LocalSqliteRepository } from "./sqlite";
import { getSupabaseAuthUser, isSupabaseConfigured, SupabaseRepository } from "./supabase-repo";
import type { AuthUser, NivaRepository } from "./types";

export type { AuthUser, NivaRepository } from "./types";

export function getRepository(): NivaRepository {
  if (isSupabaseConfigured()) {
    return new SupabaseRepository();
  }
  return new LocalSqliteRepository();
}

export async function getCurrentAuthUser(): Promise<AuthUser | null> {
  if (isSupabaseConfigured()) {
    return getSupabaseAuthUser();
  }
  const session = await getLocalSessionFromCookies();
  if (!session) return null;
  const repo = new LocalSqliteRepository();
  const profile = await repo.getProfile(session.sub);
  if (!profile) return null;
  return { userId: session.sub, email: session.email };
}

export async function requireAuthUser(): Promise<AuthUser> {
  const user = await getCurrentAuthUser();
  if (!user) {
    throw new Error("UNAUTHORIZED");
  }
  return user;
}
