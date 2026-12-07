import { NextRequest, NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api-helpers";
import { addDays, formatLocalDate } from "@/lib/date-utils";
import { getRepository, requireAuthUser } from "@/lib/db";
import { generateNivaAiResponse } from "@/lib/integrations/llm";
import { aiChatRequestSchema } from "@/lib/validation";

export async function GET() {
  try {
    const user = await requireAuthUser();
    const repo = getRepository();
    const messages = await repo.listAiMessages(user.userId, 60);
    return NextResponse.json({ messages });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE() {
  try {
    const user = await requireAuthUser();
    const repo = getRepository();
    await repo.clearAiMessages(user.userId);
    return NextResponse.json({ cleared: true });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuthUser();
    const repo = getRepository();
    const body = await req.json();
    const parsed = aiChatRequestSchema.parse(body);

    const profile = await repo.ensureProfile(user.userId, user.email);
    if (!profile.aiEnabled) {
      return jsonError(
        "NIVA AI is currently disabled in your Settings. You can re-enable it anytime.",
        403
      );
    }

    const localDate = parsed.localDate || formatLocalDate(new Date(), profile.timezone);
    const startDate = addDays(localDate, -7);

    const [prefs, habits, recentLogs, scheduleBlocks, recentMessages, journalEntries] =
      await Promise.all([
        repo.getNotificationPreferences(user.userId),
        repo.listHabits(user.userId),
        repo.listHabitLogs(user.userId, startDate, localDate),
        repo.listScheduleBlocks(user.userId, localDate, addDays(localDate, 1)),
        repo.listAiMessages(user.userId, 16),
        // Privacy guardrail: only fetch journal if explicitly opted in
        profile.shareJournalWithAi ? repo.listJournalEntries(user.userId) : Promise.resolve([]),
      ]);

    const result = await generateNivaAiResponse(parsed.message, {
      profile,
      prefs,
      habits,
      recentLogs,
      scheduleBlocks,
      recentMessages,
      journalEntries,
      localDate,
      mode: parsed.mode,
      targetTaskTitle: parsed.targetTaskTitle,
    });

    if (!result.configured) {
      return NextResponse.json(
        {
          configured: false,
          provider: result.provider,
          model: result.model,
          error: result.error,
        },
        { status: 503 }
      );
    }

    if (result.error || !result.reply) {
      return NextResponse.json(
        {
          configured: true,
          provider: result.provider,
          model: result.model,
          error: result.error || "AI response failed",
        },
        { status: 502 }
      );
    }

    const userMsg = await repo.addAiMessage(user.userId, {
      role: "user",
      content: parsed.message,
      metadata: { mode: parsed.mode },
    });

    const assistantMsg = await repo.addAiMessage(user.userId, {
      role: "assistant",
      content: result.reply,
      metadata: {
        mode: parsed.mode,
        microSteps: result.microSteps,
        proposals: result.proposals,
        provider: result.provider,
        model: result.model,
      },
    });

    return NextResponse.json({
      configured: true,
      userMessage: userMsg,
      assistantMessage: assistantMsg,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
