# PROJECT NIVA

> **"Your little companion for everyday progress."**

NIVA is a calm, ADHD-friendly personal companion and habit management platform built with Next.js (App Router), TypeScript, Tailwind CSS, Framer Motion, Recharts, and a dual-mode backend supporting **Supabase PostgreSQL + Auth (with Row Level Security)** as well as **Local Self-Hosted SQLite + Signed Session Auth** out of the box.

---

## Core Capabilities

- **Calm Pastel Identity**: Warm `#F5E9E7` background, `#ECC5C6` primary pink, `#D9A6AA` muted rose, `#A8B8A0` soft sage, editorial serif headings, subtle motion, and an interactive NIVA companion mascot.
- **Consent-First Onboarding**: Captures display name, timezone, wake/sleep windows, routine notes, starter habits, and independent preferences for all 9 notification channels. **Every external channel defaults to OFF** and every optional step can be skipped.
- **Home Dashboard**: Time-of-day greeting, live clock, circular daily completion progress, next scheduled activity, progressive disclosure for tasks/habits, quick-add task dialog, and NIVA AI check-in card.
- **ADHD-Friendly Habit Tracker**: Custom categories, priority, recurrence (daily, weekdays, weekends, custom days), drag-and-drop reordering, Daily/Weekly/Monthly views, custom reminders, and guilt-free rescheduling (`completed`, `pending`, `skipped`, `rescheduled`).
- **Smart Daily Scheduler**: Flexible time blocks, scheduled breaks, weekday-specific routines, drag-and-drop rearrangement, and time-awareness (`Happening now`, `Still open`) with `Start now`, `Reschedule`, `Skip`, and `Mark completed`.
- **Focus Mode**: Distraction-minimizing workspace hiding dashboard chrome while active, featuring a **5-minute starting mode**, optional hidden countdown timer, pause, and completion.
- **NIVA AI Personal Companion**: Server-side LLM integration (OpenAI, Anthropic, or Google Gemini) with strict non-shaming / non-medical rules, micro-step task initiation, structured JSON schedule proposals requiring explicit user confirmation, and a master disable switch.
- **Private Daily Journal**: 5 guided reflection prompts + free text with calendar history. Strictly private by default — journal contents are never sent to AI unless explicitly opted in.
- **Calendar & History + Recharts Insights**: Monthly/weekly history with past-date editing, weekly consistency & monthly trend charts, most consistent routines, and frequently postponed items (explicitly non-diagnostic and non-streak-centric).
- **Notification Control Centre**: Prominent **PAUSE ALL REMINDERS** button, quiet hours, frequency settings, per-channel switches with logged consent timestamps, delivery history, Browser Notifications / Web Push, Resend Email, OpenAI/ElevenLabs TTS Voice Messages, and Twilio Automated Calls.

---

## Architecture & Honest Integration Policy

NIVA **never simulates or fakes** external integrations. When API credentials are omitted from `.env.local`:

- **Database & Auth**: Automatically runs in **Local SQLite + Signed HttpOnly Session Auth** (`./data/niva.db`) so all user accounts, onboarding, habits, schedules, journal entries, consent logs, exports, and deletion work immediately without external setup. To run on **Supabase PostgreSQL**, set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`, and apply `supabase/migrations/001_initial_schema.sql`.
- **LLM / Email / TTS / Web Push / Telephony**: Displayed honestly as **Disconnected** in Settings and Notification Control Centre, showing the exact missing environment variables.

### Note on Google Voice vs. Automated Calling

Google Voice does not offer an official public API suitable for programmatic automated outbound calls. Therefore, NIVA implements **Twilio** as a configurable server-side telephony provider (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`) with:

- Explicit opt-in consent & timestamped consent record
- Clear automated-call disclosure in TwiML
- Daily and weekly call limits
- Quiet hours enforcement
- Immediate opt-out & `PAUSE ALL REMINDERS` override

---

## Local Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   ```bash
   cp .env.example .env.local
   ```
   Fill in `NIVA_SESSION_SECRET` (any random 32+ char string) and whichever optional integrations you want to connect:
   - **Supabase**: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - **LLM**: `LLM_PROVIDER` (`openai` | `anthropic` | `gemini`), `LLM_MODEL`, and `LLM_API_KEY` (or `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY`)
   - **Web Push**: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (generate via `npx web-push generate-vapid-keys`)
   - **Email (Resend)**: `RESEND_API_KEY`, `EMAIL_FROM`
   - **AI Voice (TTS)**: `TTS_PROVIDER` (`openai` | `elevenlabs`), `OPENAI_API_KEY` or `ELEVENLABS_API_KEY`
   - **Automated Calls (Twilio)**: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`
   - **Scheduled Background Jobs**: `CRON_SECRET`

3. **Run in development**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

---

## Verification & Testing

Run TypeScript type-checking, automated Vitest suite, and production build:

```bash
npm run typecheck
npm test
npm run build
```

---

## Production Deployment

### Supabase Migration
Apply `supabase/migrations/001_initial_schema.sql` in your Supabase SQL Editor or via Supabase CLI (`supabase db push`). Every table enforces `ENABLE ROW LEVEL SECURITY` with `auth.uid() = user_id` policies.

### Scheduled Background Reminders
Configure a cron job (e.g. Vercel Cron or GitHub Actions / external scheduler) to send an authenticated `POST` request every 5–15 minutes:
```bash
curl -X POST https://your-domain.com/api/cron/dispatch \
  -H "Authorization: Bearer $CRON_SECRET"
```

### Deploy to Vercel / Node Host
1. Push repository to GitHub/GitLab.
2. Set environment variables from `.env.example` in your hosting dashboard (all secrets remain server-side; only `NEXT_PUBLIC_*` are exposed to the client).
3. Run `npm run build && npm start`.
