"use client";

import React, { useState } from "react";
import { Sparkles, ShieldCheck, ArrowRight } from "lucide-react";
import { NivaMascot, NivaWordmark } from "./NivaBrand";
import { useNiva } from "./NivaProvider";

export function AuthView() {
  const { refreshAll, integrations } = useNiva();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setMessage(null);

    try {
      const endpoint = mode === "signup" ? "/api/auth/signup" : "/api/auth/signin";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "signup" ? { email, password, displayName } : { email, password }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not complete request");
        return;
      }
      if (data.requiresEmailConfirmation) {
        setMessage("Please check your email to confirm your account, then sign in.");
        setMode("signin");
        return;
      }
      await refreshAll();
    } catch {
      setError("Network error while signing in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F5E9E7] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
        {/* Left: Calm editorial intro */}
        <div className="space-y-6 px-2">
          <NivaWordmark />
          <div className="space-y-3">
            <h1 className="font-editorial text-3xl sm:text-4xl font-medium text-[#343434] leading-tight">
              Your little companion for everyday progress.
            </h1>
            <p className="text-[#858585] text-base leading-relaxed">
              A calm, ADHD-friendly space to remember tasks, start gently, protect your focus,
              and reflect without guilt.
            </p>
          </div>

          <div className="niva-soft-card p-5 space-y-3">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 rounded-xl bg-[#ECC5C6]/50 p-2 text-[#343434]">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#343434]">One little step at a time</p>
                <p className="text-xs text-[#858585] mt-0.5">
                  Micro-steps when starting feels heavy, flexible rescheduling when plans change.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="mt-0.5 rounded-xl bg-[#A8B8A0]/30 p-2 text-[#343434]">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#343434]">Privacy & consent first</p>
                <p className="text-xs text-[#858585] mt-0.5">
                  Every external notification channel defaults to OFF. Your private journal stays
                  yours.
                </p>
              </div>
            </div>
          </div>

          {integrations && (
            <p className="text-xs text-[#858585]">
              Storage mode: <span className="font-medium text-[#343434]">{integrations.database.label}</span>
            </p>
          )}
        </div>

        {/* Right: Auth Card */}
        <div className="niva-card p-7 sm:p-8">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-editorial text-2xl font-medium text-[#343434]">
                {mode === "signin" ? "Welcome back" : "Create your quiet space"}
              </h2>
              <p className="text-xs text-[#858585] mt-1">
                {mode === "signin"
                  ? "Pick up gently right where you left off."
                  : "Set up your personal NIVA companion."}
              </p>
            </div>
            <NivaMascot size={46} mood="encouraging" />
          </div>

          <div className="flex rounded-2xl bg-[#F5E9E7] p-1 mb-6">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setError(null);
              }}
              className={`flex-1 rounded-xl py-2 text-sm font-medium transition ${
                mode === "signin"
                  ? "bg-white text-[#343434] shadow-sm"
                  : "text-[#858585] hover:text-[#343434]"
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError(null);
              }}
              className={`flex-1 rounded-xl py-2 text-sm font-medium transition ${
                mode === "signup"
                  ? "bg-white text-[#343434] shadow-sm"
                  : "text-[#858585] hover:text-[#343434]"
              }`}
            >
              Create account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "signup" && (
              <div>
                <label className="block text-xs font-medium text-[#343434] mb-1.5">
                  What should NIVA call you?
                </label>
                <input
                  type="text"
                  className="niva-input"
                  placeholder="e.g., Maya"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#343434] mb-1.5">
                Email address
              </label>
              <input
                type="email"
                required
                className="niva-input"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#343434] mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                minLength={mode === "signup" ? 8 : 1}
                className="niva-input"
                placeholder={mode === "signup" ? "At least 8 characters" : "Enter your password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {error && (
              <div className="rounded-xl bg-[#ECC5C6]/45 border border-[#D9A6AA] px-3.5 py-2.5 text-xs text-[#343434]">
                {error}
              </div>
            )}

            {message && (
              <div className="rounded-xl bg-[#A8B8A0]/25 border border-[#A8B8A0] px-3.5 py-2.5 text-xs text-[#343434]">
                {message}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#D9A6AA] hover:bg-[#cc959a] text-[#343434] font-semibold py-3 px-4 transition disabled:opacity-60 cursor-pointer"
            >
              <span>
                {submitting
                  ? "Opening your space..."
                  : mode === "signin"
                    ? "Sign in to NIVA"
                    : "Start with NIVA"}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
