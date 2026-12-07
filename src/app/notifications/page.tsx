"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bell,
  PauseCircle,
  PlayCircle,
  PhoneCall,
  Send,
  ShieldCheck,
  Volume2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useNiva } from "@/components/NivaProvider";
import { NOTIFICATION_CHANNELS } from "@/lib/constants";
import type {
  ConsentLog,
  IntegrationStatus,
  NotificationChannel,
  NotificationLog,
  NotificationPreferences,
} from "@/lib/types";

export default function NotificationsControlCentrePage() {
  const { refreshAll } = useNiva();
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [logs, setLogs] = useState<NotificationLog[]>([]);
  const [consentLogs, setConsentLogs] = useState<ConsentLog[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationStatus | null>(null);
  const [browserPermission, setBrowserPermission] = useState<string>("default");
  const [pushCount, setPushCount] = useState(0);
  const [testFeedback, setTestFeedback] = useState<Record<string, string>>({});
  const [audioDataUrl, setAudioDataUrl] = useState<string | null>(null);
  const [testingChannel, setTestingChannel] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/notifications/preferences", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setPrefs(data.preferences);
      setLogs(data.logs ?? []);
      setConsentLogs(data.consentLogs ?? []);
      setPushCount(data.pushSubscriptionCount ?? 0);
      setIntegrations(data.integrations ?? null);
    }
  }, []);

  useEffect(() => {
    loadData();
    if (typeof window !== "undefined" && "Notification" in window) {
      setBrowserPermission(Notification.permission);
    }
  }, [loadData]);

  async function updatePrefs(patch: Record<string, unknown>) {
    const res = await fetch("/api/notifications/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = await res.json();
      setPrefs(data.preferences);
      if (data.consentLogs) setConsentLogs(data.consentLogs);
      await refreshAll();
    }
  }

  async function toggleChannel(
    def: (typeof NOTIFICATION_CHANNELS)[number],
    nextVal: boolean
  ) {
    await updatePrefs({
      [def.prefField]: nextVal,
      consentRecord: {
        channel: def.key,
        granted: nextVal,
        explanationShown: def.consentExplanation,
      },
    });
  }

  async function enableBrowserPermissionAndPush() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setTestFeedback((prev) => ({
        ...prev,
        browser: "Browser Notifications API is not supported in this browser.",
      }));
      return;
    }

    const perm = await Notification.requestPermission();
    setBrowserPermission(perm);

    if (perm === "granted" && "serviceWorker" in navigator) {
      try {
        const reg = await navigator.serviceWorker.register("/sw.js");
        const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
        if (vapidKey && "pushManager" in reg) {
          const sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: vapidKey,
          });
          const jsonSub = sub.toJSON();
          await fetch("/api/notifications/push-subscribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              endpoint: jsonSub.endpoint,
              keys: jsonSub.keys,
            }),
          });
        }
        await loadData();
      } catch {
        // Foreground Notification API still works even if PushManager isn't subscribed
      }
    }
  }

  async function runTest(channel: NotificationChannel) {
    setTestingChannel(channel);
    setAudioDataUrl(null);
    try {
      if (channel === "browser" && typeof window !== "undefined" && "Notification" in window) {
        if (Notification.permission === "granted" && !prefs?.pauseAllReminders && prefs?.browserEnabled) {
          new Notification("NIVA test notification", {
            body: "Gentle reminder test from your NIVA Notification Control Centre.",
          });
        }
      }

      const res = await fetch("/api/notifications/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel }),
      });
      const data = await res.json();
      setTestFeedback((prev) => ({
        ...prev,
        [channel]: `${data.status?.toUpperCase() || "INFO"}: ${data.message}${
          data.generatedPreview ? ` — "${data.generatedPreview}"` : ""
        }`,
      }));

      if (data.audioBase64 && data.mimeType) {
        setAudioDataUrl(`data:${data.mimeType};base64,${data.audioBase64}`);
      }
      await loadData();
    } finally {
      setTestingChannel(null);
    }
  }

  function getIntegrationBadge(req?: "email" | "webPush" | "tts" | "telephony" | "llm") {
    if (!integrations || !req) return { ok: true, label: "Ready in browser" };
    if (req === "email") {
      return integrations.email.configured
        ? { ok: true, label: `Connected (${integrations.email.provider})` }
        : { ok: false, label: `Disconnected (${integrations.email.missingEnv.join(", ")})` };
    }
    if (req === "webPush") {
      return integrations.webPush.configured
        ? { ok: true, label: `VAPID connected (${pushCount} sub)` }
        : { ok: false, label: "Browser API ready; VAPID keys not set" };
    }
    if (req === "tts") {
      return integrations.tts.configured
        ? { ok: true, label: `Connected (${integrations.tts.provider})` }
        : { ok: false, label: `Disconnected (${integrations.tts.missingEnv.join(", ")})` };
    }
    if (req === "telephony") {
      return integrations.telephony.configured
        ? { ok: true, label: `Connected (${integrations.telephony.provider})` }
        : { ok: false, label: `Disconnected (${integrations.telephony.missingEnv.join(", ")})` };
    }
    return integrations.llm.configured
      ? { ok: true, label: `Connected (${integrations.llm.provider})` }
      : { ok: false, label: "Disconnected (LLM key not set)" };
  }

  if (!prefs) {
    return (
      <AppShell>
        <p className="text-sm text-[#858585]">Loading Notification Control Centre...</p>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Top Header + Prominent PAUSE ALL REMINDERS button */}
        <div className="niva-card p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-editorial text-3xl font-medium text-[#343434]">
              Notification Control Centre
            </h1>
            <p className="text-sm text-[#858585] mt-1">
              You are always in control. Every external channel defaults to OFF and respects quiet
              hours.
            </p>
          </div>

          <button
            type="button"
            onClick={() => updatePrefs({ pauseAllReminders: !prefs.pauseAllReminders })}
            className={`inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-bold tracking-wide transition cursor-pointer shrink-0 ${
              prefs.pauseAllReminders
                ? "bg-[#A8B8A0] text-[#343434]"
                : "bg-[#D9A6AA] hover:bg-[#cc959a] text-[#343434]"
            }`}
          >
            {prefs.pauseAllReminders ? (
              <>
                <PlayCircle className="h-5 w-5" /> RESUME ALL REMINDERS
              </>
            ) : (
              <>
                <PauseCircle className="h-5 w-5" /> PAUSE ALL REMINDERS
              </>
            )}
          </button>
        </div>

        {/* Global Frequency & Quiet Hours */}
        <div className="niva-card p-6 grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#343434] mb-1">
              Reminder frequency
            </label>
            <select
              className="niva-input"
              value={prefs.frequency}
              onChange={(e) => updatePrefs({ frequency: e.target.value })}
            >
              <option value="minimal">Minimal</option>
              <option value="gentle">Gentle</option>
              <option value="structured">Structured</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#343434] mb-1">
              Quiet hours start
            </label>
            <input
              type="time"
              className="niva-input"
              value={prefs.quietHoursStart}
              onChange={(e) => updatePrefs({ quietHoursStart: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#343434] mb-1">
              Quiet hours end
            </label>
            <input
              type="time"
              className="niva-input"
              value={prefs.quietHoursEnd}
              onChange={(e) => updatePrefs({ quietHoursEnd: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#343434] mb-1">
              TTS Voice selection
            </label>
            <select
              className="niva-input"
              value={prefs.voiceId}
              onChange={(e) => updatePrefs({ voiceId: e.target.value })}
            >
              <option value="nova">Nova (Warm)</option>
              <option value="alloy">Alloy (Calm)</option>
              <option value="shimmer">Shimmer (Soft)</option>
              <option value="echo">Echo (Steady)</option>
            </select>
          </div>
        </div>

        {/* Audio Player Preview when TTS test succeeds */}
        {audioDataUrl && (
          <div className="niva-card p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-sm font-medium text-[#343434]">
              <Volume2 className="h-4 w-4 text-[#D9A6AA]" /> Generated AI voice preview
            </div>
            <audio controls src={audioDataUrl} className="max-w-sm" />
          </div>
        )}

        {/* Per-channel Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {NOTIFICATION_CHANNELS.map((ch) => {
            const enabled = prefs[ch.prefField];
            const badge = getIntegrationBadge(ch.requiresIntegration);
            return (
              <div key={ch.key} className="niva-card p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-base font-semibold text-[#343434] flex items-center gap-2">
                        <Bell className="h-4 w-4 text-[#D9A6AA]" />
                        {ch.label}
                      </h2>
                      <p className="text-xs text-[#858585] mt-0.5">{ch.shortDescription}</p>
                    </div>
                    <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={(e) => toggleChannel(ch, e.target.checked)}
                        className="h-5 w-5 accent-[#D9A6AA]"
                      />
                    </label>
                  </div>

                  <p className="text-xs text-[#858585] bg-[#F5E9E7]/65 rounded-xl p-2.5">
                    {ch.consentExplanation}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-medium ${
                        badge.ok
                          ? "bg-[#A8B8A0]/30 text-[#343434]"
                          : "bg-[#E8D8CC] text-[#343434]"
                      }`}
                    >
                      {badge.label}
                    </span>
                    {ch.key === "browser" && (
                      <span className="rounded-full bg-[#F5E9E7] px-2.5 py-0.5 text-[#858585]">
                        Permission: {browserPermission}
                      </span>
                    )}
                  </div>

                  {ch.key === "automated_calls" && (
                    <div className="rounded-2xl border border-[#E8D8CC] bg-[#F5E9E7]/50 p-3 space-y-2 text-xs">
                      <p className="text-[#858585]">
                        <PhoneCall className="inline h-3.5 w-3.5 mr-1" />
                        {integrations?.telephony.note}
                      </p>
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="tel"
                          className="niva-input col-span-3 sm:col-span-1 text-xs"
                          placeholder="+14155551234"
                          value={prefs.phoneNumber}
                          onChange={(e) =>
                            setPrefs((p) => (p ? { ...p, phoneNumber: e.target.value } : p))
                          }
                          onBlur={(e) => updatePrefs({ phoneNumber: e.target.value })}
                        />
                        <label className="text-[11px] text-[#858585]">
                          Daily max
                          <input
                            type="number"
                            min={0}
                            max={5}
                            className="niva-input mt-0.5 text-xs"
                            value={prefs.dailyCallLimit}
                            onChange={(e) =>
                              updatePrefs({ dailyCallLimit: Number(e.target.value) })
                            }
                          />
                        </label>
                        <label className="text-[11px] text-[#858585]">
                          Weekly max
                          <input
                            type="number"
                            min={0}
                            max={14}
                            className="niva-input mt-0.5 text-xs"
                            value={prefs.weeklyCallLimit}
                            onChange={(e) =>
                              updatePrefs({ weeklyCallLimit: Number(e.target.value) })
                            }
                          />
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {ch.key === "browser" && (
                      <button
                        type="button"
                        onClick={enableBrowserPermissionAndPush}
                        className="rounded-xl border border-[#E8D8CC] px-3 py-1.5 text-xs font-medium text-[#343434] hover:bg-[#F5E9E7] cursor-pointer"
                      >
                        Request browser permission
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={testingChannel === ch.key}
                      onClick={() => runTest(ch.key)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5E9E7] hover:bg-[#ECC5C6]/50 px-3.5 py-1.5 text-xs font-semibold text-[#343434] cursor-pointer"
                    >
                      <Send className="h-3 w-3" />
                      {testingChannel === ch.key ? "Testing..." : "Test channel"}
                    </button>
                  </div>

                  {testFeedback[ch.key] && (
                    <p className="text-[11px] text-[#343434] bg-[#F5E9E7] rounded-xl p-2">
                      {testFeedback[ch.key]}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Delivery & Consent History */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="niva-card p-5 space-y-3">
            <h2 className="font-editorial text-xl font-medium text-[#343434]">
              Notification history
            </h2>
            {logs.length === 0 ? (
              <p className="text-xs text-[#858585]">No notification attempts logged yet.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {logs.map((l) => (
                  <div
                    key={l.id}
                    className="rounded-2xl border border-[#E8D8CC] p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#343434]">{l.channel}</span>
                      <span className="rounded-full bg-[#F5E9E7] px-2 py-0.5 text-[10px] uppercase text-[#343434]">
                        {l.status}
                      </span>
                    </div>
                    <p className="text-[#858585]">{l.errorMessage || l.messagePreview}</p>
                    <p className="text-[10px] text-[#858585]">{l.createdAt}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="niva-card p-5 space-y-3">
            <h2 className="font-editorial text-xl font-medium text-[#343434] flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#A8B8A0]" /> Consent records
            </h2>
            {consentLogs.length === 0 ? (
              <p className="text-xs text-[#858585]">
                Every permission grant or revocation is recorded here with a timestamp.
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {consentLogs.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-2xl border border-[#E8D8CC] p-3 text-xs space-y-0.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#343434]">{c.channel}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          c.granted ? "bg-[#A8B8A0]/30" : "bg-[#E8D8CC]"
                        }`}
                      >
                        {c.granted ? "Consented ON" : "Turned OFF"}
                      </span>
                    </div>
                    <p className="text-[10px] text-[#858585]">{c.createdAt}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
