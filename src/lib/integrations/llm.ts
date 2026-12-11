import crypto from "node:crypto";
import { z } from "zod";
import type {
  AiMessage,
  AiProposal,
  Habit,
  HabitLog,
  JournalEntry,
  NotificationPreferences,
  ScheduleBlock,
  UserProfile,
} from "@/lib/types";
import { resolveLlmConfig } from "./status";

export const NIVA_SYSTEM_RULES = `You are NIVA ("Your little companion for everyday progress"), an AI-powered personal ADHD accountability companion.

STRICT BEHAVIOUR RULES:
1. Be gentle, warm, calm, encouraging, and concise. Avoid overwhelming walls of text.
2. NEVER shame, scold, threaten, or guilt-trip the user.
3. NEVER pretend to be a human. Be honest that you are an AI companion.
4. NEVER claim to be a therapist, doctor, or clinician, and NEVER diagnose ADHD or prescribe medical treatment.
5. Respect the user's pace: break tasks into tiny, low-friction starting steps ("just open the notebook", "set a 5-minute gentle start").
6. Never treat a missed or skipped habit as a personal failure — offer gentle rescheduling or shrinking the step.
7. Only modify schedules or habits by returning structured proposals that the user must explicitly confirm in the UI.

OUTPUT FORMAT:
Return strictly valid JSON matching this schema:
{
  "reply": "Warm, concise natural-language message to the user.",
  "microSteps": ["Optional array of 2-4 tiny concrete starting steps if the user feels stuck"],
  "proposals": [
    {
      "kind": "create_schedule_block" | "reschedule_block" | "create_habit" | "break_down_steps",
      "summary": "Short human-readable description of the change for the confirmation button",
      "payload": {
        "title": "Optional string",
        "startTime": "Optional HH:MM",
        "durationMin": 15,
        "blockDate": "Optional YYYY-MM-DD",
        "blockType": "task | habit | break | routine",
        "blockId": "Optional existing block id when rescheduling",
        "category": "Optional habit category",
        "steps": ["Optional array of steps"]
      }
    }
  ]
}`;

const structuredLlmOutputSchema = z.object({
  reply: z.string().min(1),
  microSteps: z.array(z.string()).optional().default([]),
  proposals: z
    .array(
      z.object({
        kind: z.enum([
          "create_schedule_block",
          "reschedule_block",
          "create_habit",
          "break_down_steps",
        ]),
        summary: z.string().min(1),
        payload: z.record(z.unknown()).optional().default({}),
      })
    )
    .optional()
    .default([]),
});

export interface AiContextPayload {
  profile: UserProfile;
  prefs: NotificationPreferences;
  habits: Habit[];
  recentLogs: HabitLog[];
  scheduleBlocks: ScheduleBlock[];
  recentMessages: AiMessage[];
  journalEntries: JournalEntry[]; // Only populated if profile.shareJournalWithAi === true
  localDate: string;
  mode: string;
  targetTaskTitle?: string;
}

export function buildUserContextSnapshot(ctx: AiContextPayload): Record<string, unknown> {
  const snapshot: Record<string, unknown> = {
    todayDate: ctx.localDate,
    mode: ctx.mode,
    targetTaskTitle: ctx.targetTaskTitle || null,
    user: {
      displayName: ctx.profile.displayName,
      timezone: ctx.profile.timezone,
      wakeTime: ctx.profile.wakeTime,
      sleepTime: ctx.profile.sleepTime,
      dailyRoutine: ctx.profile.dailyRoutine,
    },
    reminderPreferences: {
      frequency: ctx.prefs.frequency,
      pauseAllReminders: ctx.prefs.pauseAllReminders,
      quietHours: `${ctx.prefs.quietHoursStart} - ${ctx.prefs.quietHoursEnd}`,
    },
    habits: ctx.habits.map((h) => ({
      id: h.id,
      name: h.name,
      category: h.category,
      scheduledTime: h.scheduledTime,
      estimatedDurationMin: h.estimatedDurationMin,
      priority: h.priority,
      recurrence: h.recurrence,
    })),
    recentHabitLogs: ctx.recentLogs.slice(0, 30).map((l) => ({
      habitId: l.habitId,
      logDate: l.logDate,
      status: l.status,
      rescheduledTo: l.rescheduledTo,
    })),
    scheduleBlocks: ctx.scheduleBlocks.slice(0, 30).map((b) => ({
      id: b.id,
      title: b.title,
      blockDate: b.blockDate,
      startTime: b.startTime,
      durationMin: b.durationMin,
      blockType: b.blockType,
      status: b.status,
    })),
  };

  // Privacy rule: NEVER transmit journal contents unless explicitly enabled by user
  if (ctx.profile.shareJournalWithAi && ctx.journalEntries.length > 0) {
    snapshot.recentJournalOptIn = ctx.journalEntries.slice(0, 3).map((j) => ({
      date: j.entryDate,
      howWasToday: j.howWasToday,
      wentWell: j.wentWell,
      tomorrowEasier: j.tomorrowEasier,
    }));
  }

  return snapshot;
}

export interface LlmResult {
  configured: boolean;
  provider: string;
  model: string;
  reply?: string;
  microSteps?: string[];
  proposals?: AiProposal[];
  error?: string;
}

function parseJsonResponse(rawText: string): {
  reply: string;
  microSteps: string[];
  proposals: AiProposal[];
} {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    const validated = structuredLlmOutputSchema.safeParse(parsed);
    if (validated.success) {
      return {
        reply: validated.data.reply,
        microSteps: validated.data.microSteps,
        proposals: validated.data.proposals.map((p) => ({
          id: crypto.randomUUID(),
          kind: p.kind,
          summary: p.summary,
          payload: p.payload,
          applied: false,
        })),
      };
    }
  } catch {
    // Fallback if model returned plain text despite JSON instruction
  }

  return {
    reply: rawText.trim(),
    microSteps: [],
    proposals: [],
  };
}

export async function generateNivaAiResponse(
  userMessage: string,
  ctx: AiContextPayload
): Promise<LlmResult> {
  const cfg = resolveLlmConfig();
  if (!cfg.configured) {
    return {
      configured: false,
      provider: cfg.provider,
      model: cfg.model,
      error:
        "NIVA AI LLM provider is disconnected. Configure LLM_API_KEY (or OPENAI_API_KEY / ANTHROPIC_API_KEY / GEMINI_API_KEY) in .env.local to enable live AI responses.",
    };
  }

  const contextJson = JSON.stringify(buildUserContextSnapshot(ctx));
  const history = ctx.recentMessages.slice(-8).map((m) => ({
    role: m.role === "assistant" ? ("assistant" as const) : ("user" as const),
    content: m.content,
  }));

  try {
    let rawText = "";

    if (cfg.provider === "anthropic") {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": cfg.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: cfg.model,
          max_tokens: 900,
          system: `${NIVA_SYSTEM_RULES}\n\nUSER CONTEXT JSON:\n${contextJson}`,
          messages: [...history, { role: "user", content: userMessage }],
        }),
      });
      if (!res.ok) {
        const errBody = await res.text();
        return {
          configured: true,
          provider: cfg.provider,
          model: cfg.model,
          error: `Anthropic API error (${res.status}): ${errBody.slice(0, 200)}`,
        };
      }
      const data = (await res.json()) as {
        content?: Array<{ type: string; text?: string }>;
      };
      rawText = data.content?.find((c) => c.type === "text")?.text || "";
    } else if (cfg.provider === "gemini") {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: `${NIVA_SYSTEM_RULES}\n\nUSER CONTEXT JSON:\n${contextJson}` }],
          },
          contents: [
            ...history.map((m) => ({
              role: m.role === "assistant" ? "model" : "user",
              parts: [{ text: m.content }],
            })),
            { role: "user", parts: [{ text: userMessage }] },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.6,
          },
        }),
      });
      if (!res.ok) {
        const errBody = await res.text();
        return {
          configured: true,
          provider: cfg.provider,
          model: cfg.model,
          error: `Gemini API error (${res.status}): ${errBody.slice(0, 200)}`,
        };
      }
      const data = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string; thought?: boolean }> };
        }>;
      };
      const parts = data.candidates?.[0]?.content?.parts ?? [];
      rawText = parts.find((p) => !p.thought && p.text)?.text || parts[0]?.text || "";
    } else {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          model: cfg.model,
          response_format: { type: "json_object" },
          temperature: 0.6,
          messages: [
            {
              role: "system",
              content: `${NIVA_SYSTEM_RULES}\n\nUSER CONTEXT JSON:\n${contextJson}`,
            },
            ...history,
            { role: "user", content: userMessage },
          ],
        }),
      });
      if (!res.ok) {
        const errBody = await res.text();
        return {
          configured: true,
          provider: cfg.provider,
          model: cfg.model,
          error: `OpenAI API error (${res.status}): ${errBody.slice(0, 200)}`,
        };
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawText = data.choices?.[0]?.message?.content || "";
    }

    if (!rawText) {
      return {
        configured: true,
        provider: cfg.provider,
        model: cfg.model,
        error: "LLM returned an empty response.",
      };
    }

    const structured = parseJsonResponse(rawText);
    return {
      configured: true,
      provider: cfg.provider,
      model: cfg.model,
      reply: structured.reply,
      microSteps: structured.microSteps,
      proposals: structured.proposals,
    };
  } catch (err) {
    return {
      configured: true,
      provider: cfg.provider,
      model: cfg.model,
      error: err instanceof Error ? err.message : "Unexpected LLM request error",
    };
  }
}

export async function generatePlainTextForChannel(
  prompt: string,
  ctx: AiContextPayload
): Promise<{ ok: boolean; text?: string; error?: string }> {
  const result = await generateNivaAiResponse(prompt, ctx);
  if (!result.configured || !result.reply) {
    return { ok: false, error: result.error || "LLM unconfigured" };
  }
  return { ok: true, text: result.reply };
}
