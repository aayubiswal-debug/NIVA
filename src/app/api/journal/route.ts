import { NextRequest, NextResponse } from "next/server";
import { handleRouteError } from "@/lib/api-helpers";
import { getRepository, requireAuthUser } from "@/lib/db";
import { journalUpsertSchema } from "@/lib/validation";

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuthUser();
    const date = req.nextUrl.searchParams.get("date");
    const repo = getRepository();
    if (date) {
      const entry = await repo.getJournalEntryByDate(user.userId, date);
      return NextResponse.json({ entry });
    }
    const entries = await repo.listJournalEntries(user.userId);
    return NextResponse.json({ entries });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuthUser();
    const body = await req.json();
    const parsed = journalUpsertSchema.parse(body);
    const repo = getRepository();
    const entry = await repo.upsertJournalEntry(user.userId, parsed);
    return NextResponse.json({ entry });
  } catch (err) {
    return handleRouteError(err);
  }
}
