"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Loader2, Send, ShieldAlert, Sparkles, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { NivaMascot } from "@/components/NivaBrand";
import { useNiva } from "@/components/NivaProvider";
import type { AiMessage, AiProposal } from "@/lib/types";

const QUICK_PROMPTS = [
  { label: "I can't get myself to study.", mode: "task_initiation" as const },
  { label: "I forgot what I was supposed to do.", mode: "chat" as const },
  { label: "Can you help me plan tomorrow?", mode: "plan_tomorrow" as const },
  { label: "I have too many things to finish.", mode: "chat" as const },
];

const CHECKIN_ACTIONS = [
  {
    label: "Morning check-in",
    mode: "morning_checkin" as const,
    prompt: "Please give me a calm morning check-in based on my schedule today.",
  },
  {
    label: "Break down a task",
    mode: "task_initiation" as const,
    prompt: "Help me start my next pending activity with tiny, zero-pressure steps.",
  },
  {
    label: "Missed task support",
    mode: "missed_task" as const,
    prompt: "I missed an earlier activity today. Can you help me gently reschedule or simplify it?",
  },
  {
    label: "Evening reflection",
    mode: "evening_reflection" as const,
    prompt: "Walk me through a gentle evening reflection about today.",
  },
];

export default function CompanionPage() {
  const { profile, integrations, todayDate, refreshAll } = useNiva();
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [appliedProposals, setAppliedProposals] = useState<Record<string, boolean>>({});

  useEffect(() => {
    fetch("/api/ai/chat")
      .then((r) => r.json())
      .then((data) => setMessages(data.messages ?? []))
      .catch(() => {});
  }, []);

  async function sendMessage(text: string, mode = "chat") {
    if (!text.trim() || sending) return;
    setSending(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text.trim(), mode, localDate: todayDate }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not reach NIVA AI");
        return;
      }
      setMessages((prev) => [...prev, data.userMessage, data.assistantMessage]);
      setInput("");
    } catch {
      setErrorMsg("Network error sending message to NIVA AI.");
    } finally {
      setSending(false);
    }
  }

  async function handleApplyProposal(proposal: AiProposal) {
    const res = await fetch("/api/ai/apply-proposal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: proposal.kind, payload: proposal.payload }),
    });
    if (res.ok) {
      setAppliedProposals((prev) => ({ ...prev, [proposal.id]: true }));
      await refreshAll();
    }
  }

  async function handleClearHistory() {
    await fetch("/api/ai/chat", { method: "DELETE" });
    setMessages([]);
  }

  async function toggleAiEnabled() {
    if (!profile) return;
    await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ aiEnabled: !profile.aiEnabled }),
    });
    await refreshAll();
  }

  return (
    <AppShell>
      <div className="space-y-5 max-w-4xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <NivaMascot size={48} mood="encouraging" />
            <div>
              <h1 className="font-editorial text-3xl font-medium text-[#343434]">NIVA AI</h1>
              <p className="text-xs text-[#858585]">
                Gentle AI companion — never shames, never diagnoses, always asks before editing your schedule.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleAiEnabled}
              className={`rounded-2xl border px-3.5 py-2 text-xs font-medium cursor-pointer ${
                profile?.aiEnabled
                  ? "border-[#A8B8A0] bg-[#A8B8A0]/20 text-[#343434]"
                  : "border-[#E8D8CC] bg-white text-[#858585]"
              }`}
            >
              {profile?.aiEnabled ? "AI Enabled" : "AI Disabled"}
            </button>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleClearHistory}
                title="Clear chat history"
                className="rounded-2xl border border-[#E8D8CC] bg-white p-2 text-[#858585] hover:text-[#343434] cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Honest integration status banner */}
        {integrations && !integrations.llm.configured && (
          <div className="rounded-3xl bg-[#E8D8CC]/70 border border-[#D9A6AA] p-5 flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-[#343434] shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs text-[#343434]">
              <p className="font-semibold">
                LLM integration is disconnected ({integrations.llm.provider})
              </p>
              <p className="text-[#858585]">
                NIVA never fakes AI responses. Add{" "}
                <code className="rounded bg-white px-1.5 py-0.5 text-[#343434]">
                  {integrations.llm.missingEnv.join(", ")}
                </code>{" "}
                to your server <code className="rounded bg-white px-1.5 py-0.5">.env.local</code>{" "}
                file to connect OpenAI, Anthropic, or Gemini.
              </p>
            </div>
          </div>
        )}

        {!profile?.aiEnabled && (
          <div className="niva-card p-6 text-center space-y-2">
            <p className="text-sm font-medium text-[#343434]">
              NIVA AI is currently turned off.
            </p>
            <p className="text-xs text-[#858585]">
              Your habits, schedule, focus mode, and journal continue working independently.
            </p>
          </div>
        )}

        {/* Quick capability chips */}
        <div className="flex flex-wrap gap-2">
          {CHECKIN_ACTIONS.map((act) => (
            <button
              key={act.label}
              type="button"
              disabled={!profile?.aiEnabled || sending}
              onClick={() => sendMessage(act.prompt, act.mode)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#E8D8CC] hover:border-[#D9A6AA] px-3.5 py-1.5 text-xs font-medium text-[#343434] disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#D9A6AA]" /> {act.label}
            </button>
          ))}
        </div>

        {/* Conversation Thread */}
        <div className="niva-card p-5 sm:p-6 space-y-4 min-h-[360px] max-h-[55vh] overflow-y-auto">
          {messages.length === 0 ? (
            <div className="py-8 text-center space-y-4">
              <p className="text-sm text-[#858585]">
                Tell NIVA what feels hard right now, or tap a prompt below:
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    disabled={!profile?.aiEnabled || sending}
                    onClick={() => sendMessage(q.label, q.mode)}
                    className="rounded-2xl bg-[#F5E9E7] hover:bg-[#ECC5C6]/50 px-4 py-2 text-xs font-medium text-[#343434] transition cursor-pointer disabled:opacity-50"
                  >
                    &ldquo;{q.label}&rdquo;
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-3xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === "user"
                      ? "bg-[#ECC5C6]/70 text-[#343434]"
                      : "bg-[#F5E9E7]/85 border border-[#E8D8CC] text-[#343434]"
                  }`}
                >
                  <p className="whitespace-pre-wrap">{m.content}</p>

                  {m.metadata?.microSteps && m.metadata.microSteps.length > 0 && (
                    <div className="mt-3 rounded-2xl bg-white p-3 space-y-1.5 border border-[#E8D8CC]">
                      <p className="text-xs font-semibold text-[#343434]">Tiny starting steps</p>
                      <ol className="list-decimal list-inside space-y-1 text-xs text-[#343434]">
                        {m.metadata.microSteps.map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {m.metadata?.proposals && m.metadata.proposals.length > 0 && (
                    <div className="mt-3 space-y-2">
                      <p className="text-[11px] font-medium text-[#858585]">
                        Suggested update (requires your confirmation):
                      </p>
                      {m.metadata.proposals.map((prop) => {
                        const done = appliedProposals[prop.id] || prop.applied;
                        return (
                          <div
                            key={prop.id}
                            className="rounded-2xl bg-white border border-[#D9A6AA]/60 p-3 flex items-center justify-between gap-3"
                          >
                            <span className="text-xs text-[#343434]">{prop.summary}</span>
                            <button
                              type="button"
                              disabled={done}
                              onClick={() => handleApplyProposal(prop)}
                              className={`rounded-xl px-3 py-1.5 text-xs font-semibold shrink-0 cursor-pointer ${
                                done
                                  ? "bg-[#A8B8A0]/40 text-[#343434]"
                                  : "bg-[#D9A6AA] hover:bg-[#cc959a] text-[#343434]"
                              }`}
                            >
                              {done ? (
                                <span className="inline-flex items-center gap-1">
                                  <Check className="h-3 w-3" /> Confirmed
                                </span>
                              ) : (
                                "Confirm & apply"
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {errorMsg && (
          <div className="rounded-2xl bg-[#ECC5C6]/45 border border-[#D9A6AA] px-4 py-3 text-xs text-[#343434]">
            {errorMsg}
          </div>
        )}

        {/* Chat composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input, "chat");
          }}
          className="niva-card p-3 flex items-center gap-2"
        >
          <input
            type="text"
            disabled={!profile?.aiEnabled || sending}
            className="flex-1 bg-transparent px-3 py-2 text-sm text-[#343434] focus:outline-none disabled:opacity-50"
            placeholder={
              profile?.aiEnabled
                ? "Ask NIVA for a gentle breakdown, rescheduling help, or a calm check-in..."
                : "Enable NIVA AI above to chat"
            }
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <button
            type="submit"
            disabled={!profile?.aiEnabled || sending || !input.trim()}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-[#D9A6AA] hover:bg-[#cc959a] px-4 py-2.5 text-sm font-semibold text-[#343434] disabled:opacity-50 cursor-pointer"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            <span>Send</span>
          </button>
        </form>

        <p className="text-[11px] text-[#858585] text-center">
          NIVA is an AI companion, not a therapist or medical provider. Journal sharing is{" "}
          <Link href="/journal" className="underline">
            {profile?.shareJournalWithAi ? "explicitly enabled" : "strictly private (OFF)"}
          </Link>
          .
        </p>
      </div>
    </AppShell>
  );
}
