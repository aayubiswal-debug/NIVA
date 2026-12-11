import { isPostgresConfigured } from "@/lib/db/postgres";
import { isSupabaseConfigured } from "@/lib/db/supabase-repo";
import type { IntegrationStatus } from "@/lib/types";

export function resolveLlmConfig() {
  const explicitProvider = (process.env.LLM_PROVIDER || "").toLowerCase();
  const openaiKey = process.env.OPENAI_API_KEY || (explicitProvider === "openai" ? process.env.LLM_API_KEY : "");
  const anthropicKey =
    process.env.ANTHROPIC_API_KEY || (explicitProvider === "anthropic" ? process.env.LLM_API_KEY : "");
  const geminiKey =
    process.env.GEMINI_API_KEY || (explicitProvider === "gemini" ? process.env.LLM_API_KEY : "");

  const provider =
    explicitProvider ||
    (openaiKey ? "openai" : anthropicKey ? "anthropic" : geminiKey ? "gemini" : "openai");

  const apiKey =
    process.env.LLM_API_KEY ||
    (provider === "anthropic"
      ? anthropicKey
      : provider === "gemini"
        ? geminiKey
        : openaiKey) ||
    "";

  const defaultModel =
    provider === "anthropic"
      ? "claude-3-5-haiku-latest"
      : provider === "gemini"
        ? "gemini-3.5-flash"
        : "gpt-4o-mini";

  const model = process.env.LLM_MODEL || defaultModel;
  return { provider, apiKey, model, configured: Boolean(apiKey) };
}

export function resolveEmailConfig() {
  const provider = (process.env.EMAIL_PROVIDER || "resend").toLowerCase();
  const apiKey = process.env.RESEND_API_KEY || "";
  const from = process.env.EMAIL_FROM || "";
  const configured = Boolean(apiKey && from);
  const missingEnv: string[] = [];
  if (!apiKey) missingEnv.push("RESEND_API_KEY");
  if (!from) missingEnv.push("EMAIL_FROM");
  return { provider, apiKey, from, configured, missingEnv };
}

export function resolveWebPushConfig() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";
  const privateKey = process.env.VAPID_PRIVATE_KEY || "";
  const subject = process.env.VAPID_SUBJECT || "mailto:hello@niva.example.com";
  const missingEnv: string[] = [];
  if (!publicKey) missingEnv.push("NEXT_PUBLIC_VAPID_PUBLIC_KEY");
  if (!privateKey) missingEnv.push("VAPID_PRIVATE_KEY");
  return {
    publicKey,
    privateKey,
    subject,
    configured: Boolean(publicKey && privateKey),
    missingEnv,
  };
}

export function resolveTtsConfig() {
  const provider = (process.env.TTS_PROVIDER || "openai").toLowerCase();
  const openaiKey = process.env.OPENAI_API_KEY || "";
  const elevenKey = process.env.ELEVENLABS_API_KEY || "";
  const configured =
    provider === "elevenlabs" ? Boolean(elevenKey) : Boolean(openaiKey);
  const missingEnv: string[] = [];
  if (provider === "elevenlabs" && !elevenKey) missingEnv.push("ELEVENLABS_API_KEY");
  if (provider !== "elevenlabs" && !openaiKey) missingEnv.push("OPENAI_API_KEY");
  return { provider, openaiKey, elevenKey, configured, missingEnv };
}

export function resolveTelephonyConfig() {
  const provider = (process.env.TELEPHONY_PROVIDER || "twilio").toLowerCase();
  const accountSid = process.env.TWILIO_ACCOUNT_SID || "";
  const authToken = process.env.TWILIO_AUTH_TOKEN || "";
  const fromNumber = process.env.TWILIO_FROM_NUMBER || "";
  const missingEnv: string[] = [];
  if (!accountSid) missingEnv.push("TWILIO_ACCOUNT_SID");
  if (!authToken) missingEnv.push("TWILIO_AUTH_TOKEN");
  if (!fromNumber) missingEnv.push("TWILIO_FROM_NUMBER");
  return {
    provider,
    accountSid,
    authToken,
    fromNumber,
    configured: Boolean(accountSid && authToken && fromNumber),
    missingEnv,
  };
}

export function getIntegrationStatus(): IntegrationStatus {
  const supabase = isSupabaseConfigured();
  const postgres = isPostgresConfigured();
  const llm = resolveLlmConfig();
  const email = resolveEmailConfig();
  const webPush = resolveWebPushConfig();
  const tts = resolveTtsConfig();
  const telephony = resolveTelephonyConfig();

  return {
    database: {
      mode: supabase ? "supabase" : postgres ? "postgres" : "local-sqlite",
      connected: true,
      label: supabase
        ? "Supabase PostgreSQL + Auth (RLS enabled)"
        : postgres
          ? "Cloud PostgreSQL SQL Server + Signed Session Auth"
          : "Local SQLite + Signed Session Auth",
    },
    llm: {
      configured: llm.configured,
      provider: llm.provider,
      model: llm.model,
      missingEnv: llm.configured ? [] : ["LLM_API_KEY (or OPENAI_API_KEY / ANTHROPIC_API_KEY / GEMINI_API_KEY)"],
    },
    email: {
      configured: email.configured,
      provider: email.provider,
      missingEnv: email.missingEnv,
    },
    webPush: {
      configured: webPush.configured,
      publicKeyPresent: Boolean(webPush.publicKey),
      missingEnv: webPush.missingEnv,
    },
    tts: {
      configured: tts.configured,
      provider: tts.provider,
      missingEnv: tts.missingEnv,
    },
    telephony: {
      configured: telephony.configured,
      provider: telephony.provider,
      missingEnv: telephony.missingEnv,
      note: "Google Voice does not offer an official API for automated outbound calls. NIVA uses Twilio as a configurable telephony provider.",
    },
  };
}
