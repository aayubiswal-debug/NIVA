import type { NotificationChannel } from "./types";

export const NIVA_COLORS = {
  primaryPink: "#ECC5C6",
  background: "#F5E9E7",
  white: "#FFFFFF",
  mutedRose: "#D9A6AA",
  warmBeige: "#E8D8CC",
  darkCharcoal: "#343434",
  mutedGrey: "#858585",
  softSage: "#A8B8A0",
} as const;

export const NIVA_BRAND = {
  name: "NIVA",
  tagline: "Your little companion for everyday progress.",
} as const;

export const DEFAULT_CATEGORIES = [
  "Morning Care",
  "Focus & Study",
  "Movement",
  "Rest & Reset",
  "Home",
];

export interface ChannelDefinition {
  key: NotificationChannel;
  prefField:
    | "inAppEnabled"
    | "browserEnabled"
    | "emailRemindersEnabled"
    | "aiEmailsEnabled"
    | "voiceMessagesEnabled"
    | "automatedCallsEnabled"
    | "morningCheckinEnabled"
    | "eveningCheckinEnabled"
    | "weeklySummaryEnabled";
  label: string;
  shortDescription: string;
  consentExplanation: string;
  isExternal: boolean;
  requiresIntegration?: "email" | "webPush" | "tts" | "telephony" | "llm";
}

export const NOTIFICATION_CHANNELS: ChannelDefinition[] = [
  {
    key: "in_app",
    prefField: "inAppEnabled",
    label: "In-app reminders",
    shortDescription: "Gentle reminder cards inside NIVA while the app is open.",
    consentExplanation:
      "Displays gentle, non-intrusive reminder cards inside NIVA for upcoming activities. Never leaves your browser or shares external data.",
    isExternal: false,
  },
  {
    key: "browser",
    prefField: "browserEnabled",
    label: "Browser notifications",
    shortDescription: "Desktop or mobile browser alerts via the Notifications API & Web Push.",
    consentExplanation:
      "Requests your browser's notification permission so NIVA can send gentle reminders before scheduled tasks even when the tab is minimized.",
    isExternal: true,
    requiresIntegration: "webPush",
  },
  {
    key: "email_reminders",
    prefField: "emailRemindersEnabled",
    label: "Email reminders",
    shortDescription: "Simple scheduled reminder emails sent to your account address.",
    consentExplanation:
      "Sends scheduled task and habit reminder emails through NIVA's configured server email provider. You can pause or unsubscribe anytime.",
    isExternal: true,
    requiresIntegration: "email",
  },
  {
    key: "ai_emails",
    prefField: "aiEmailsEnabled",
    label: "AI-generated personalised emails",
    shortDescription: "Warm, tailored daily notes written by NIVA AI from your schedule.",
    consentExplanation:
      "Allows NIVA's server-side LLM and email provider to compose personalised encouraging emails using your approved schedule and habit status (never your private journal unless explicitly allowed).",
    isExternal: true,
    requiresIntegration: "email",
  },
  {
    key: "voice_messages",
    prefField: "voiceMessagesEnabled",
    label: "AI voice messages",
    shortDescription: "Short spoken reminders generated with text-to-speech.",
    consentExplanation:
      "Generates short, calm spoken audio greetings and gentle initiation prompts via the configured text-to-speech provider. Respects quiet hours.",
    isExternal: true,
    requiresIntegration: "tts",
  },
  {
    key: "automated_calls",
    prefField: "automatedCallsEnabled",
    label: "Automated voice calls",
    shortDescription: "Optional brief automated phone call for critical anchors.",
    consentExplanation:
      "Explicit consent required: places brief automated calls via Twilio with a clear automated disclosure, strict daily/weekly limits, quiet hours, and immediate opt-out. Never simulated.",
    isExternal: true,
    requiresIntegration: "telephony",
  },
  {
    key: "morning_checkin",
    prefField: "morningCheckinEnabled",
    label: "Morning AI check-ins",
    shortDescription: "A gentle morning overview to pick one easy first step.",
    consentExplanation:
      "Prepares a calm morning check-in after your wake time summarizing up to a few key activities for the day.",
    isExternal: true,
    requiresIntegration: "llm",
  },
  {
    key: "evening_checkin",
    prefField: "eveningCheckinEnabled",
    label: "Evening AI check-ins",
    shortDescription: "Soft end-of-day reflection without judgement.",
    consentExplanation:
      "Offers a gentle evening check-in before your sleep time asking what went well and what could feel easier tomorrow.",
    isExternal: true,
    requiresIntegration: "llm",
  },
  {
    key: "weekly_summary",
    prefField: "weeklySummaryEnabled",
    label: "Weekly AI summaries",
    shortDescription: "A calm weekly recap highlighting routines that felt steady.",
    consentExplanation:
      "Sends a supportive weekly pattern summary focusing on what worked well rather than streaks or missed days.",
    isExternal: true,
    requiresIntegration: "email",
  },
];

export const JOURNAL_PROMPTS = [
  {
    key: "howWasToday" as const,
    question: "How was today?",
    placeholder: "Low energy, surprisingly steady, a bit scattered — anything goes...",
  },
  {
    key: "wentWell" as const,
    question: "What went well?",
    placeholder: "Even opening a single tab or drinking water counts.",
  },
  {
    key: "distractedMe" as const,
    question: "What distracted me?",
    placeholder: "No blame — noticing patterns gently helps us adjust.",
  },
  {
    key: "startingDifficult" as const,
    question: "What made starting difficult?",
    placeholder: "Unclear first step, noise, overwhelm, fatigue...",
  },
  {
    key: "tomorrowEasier" as const,
    question: "What could make tomorrow easier?",
    placeholder: "A smaller first step, moving a block later, or scheduling a real break.",
  },
];
