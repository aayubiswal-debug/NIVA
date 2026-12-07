"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  Sun,
  CheckCircle2,
  CalendarClock,
  Target,
  CalendarDays,
  Sparkles,
  BookHeart,
  BarChart3,
  Bell,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  PauseCircle,
  PlayCircle,
  LogOut,
} from "lucide-react";
import { AuthView } from "./AuthView";
import { NivaMascot, NivaWordmark } from "./NivaBrand";
import { useNiva } from "./NivaProvider";

export const NAV_ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/today", label: "Today's Plan", icon: Sun },
  { href: "/habits", label: "Habits", icon: CheckCircle2 },
  { href: "/schedule", label: "Schedule", icon: CalendarClock },
  { href: "/focus", label: "Focus Mode", icon: Target },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/companion", label: "NIVA AI", icon: Sparkles },
  { href: "/journal", label: "Journal", icon: BookHeart },
  { href: "/insights", label: "Insights", icon: BarChart3 },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({
  children,
  hideChrome = false,
}: {
  children: React.ReactNode;
  hideChrome?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    loading,
    authenticated,
    profile,
    preferences,
    activeReminder,
    dismissReminder,
    togglePauseAll,
    refreshAll,
  } = useNiva();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5E9E7] flex flex-col items-center justify-center gap-4">
        <NivaMascot size={56} mood="calm" />
        <p className="text-sm text-[#858585]">Preparing your calm space...</p>
      </div>
    );
  }

  if (!authenticated) {
    return <AuthView />;
  }

  // Redirect first-time users to onboarding unless already on /onboarding
  if (profile && !profile.onboardingCompleted && pathname !== "/onboarding") {
    return (
      <div className="min-h-screen bg-[#F5E9E7] flex flex-col items-center justify-center p-6">
        <div className="niva-card max-w-md w-full p-7 text-center space-y-4">
          <div className="flex justify-center">
            <NivaMascot size={58} mood="encouraging" />
          </div>
          <h1 className="font-editorial text-2xl font-medium text-[#343434]">
            Welcome to NIVA, {profile.displayName}
          </h1>
          <p className="text-sm text-[#858585]">
            Let&apos;s take a calm minute to personalise your wake time, gentle routines, and
            notification choices. Every optional step can be skipped.
          </p>
          <button
            type="button"
            onClick={() => router.push("/onboarding")}
            className="w-full rounded-2xl bg-[#D9A6AA] hover:bg-[#cc959a] text-[#343434] font-semibold py-3 transition cursor-pointer"
          >
            Begin gentle onboarding
          </button>
        </div>
      </div>
    );
  }

  if (hideChrome || pathname === "/onboarding") {
    return <main className="min-h-screen bg-[#F5E9E7]">{children}</main>;
  }

  async function handleSignOut() {
    await fetch("/api/auth/signout", { method: "POST" });
    await refreshAll();
  }

  return (
    <div className="min-h-screen bg-[#F5E9E7] flex flex-col lg:flex-row">
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-white/85 backdrop-blur-sm border-r border-[#E8D8CC] transition-all duration-200 sticky top-0 h-screen ${
          collapsed ? "w-20" : "w-64"
        }`}
        aria-label="Primary navigation"
      >
        <div className="flex items-center justify-between px-4 py-5 border-b border-[#E8D8CC]/70">
          <Link href="/" className="focus:outline-none">
            <NivaWordmark compact={collapsed} />
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="rounded-xl p-1.5 text-[#858585] hover:bg-[#F5E9E7] hover:text-[#343434] transition cursor-pointer"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-[#ECC5C6]/65 text-[#343434] shadow-sm"
                    : "text-[#858585] hover:bg-[#F5E9E7] hover:text-[#343434]"
                } ${collapsed ? "justify-center" : ""}`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#E8D8CC]/70 space-y-2">
          {preferences && (
            <button
              type="button"
              onClick={() => togglePauseAll(!preferences.pauseAllReminders)}
              title={
                preferences.pauseAllReminders
                  ? "Reminders paused — click to resume"
                  : "Pause all reminders"
              }
              className={`w-full flex items-center gap-2 rounded-2xl px-3 py-2 text-xs font-medium transition cursor-pointer ${
                preferences.pauseAllReminders
                  ? "bg-[#E8D8CC] text-[#343434]"
                  : "bg-[#F5E9E7] text-[#858585] hover:text-[#343434]"
              } ${collapsed ? "justify-center" : ""}`}
            >
              {preferences.pauseAllReminders ? (
                <PlayCircle className="h-4 w-4 shrink-0" />
              ) : (
                <PauseCircle className="h-4 w-4 shrink-0" />
              )}
              {!collapsed && (
                <span>
                  {preferences.pauseAllReminders ? "Reminders paused" : "Pause reminders"}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            className={`w-full flex items-center gap-2 rounded-2xl px-3 py-2 text-xs text-[#858585] hover:bg-[#F5E9E7] hover:text-[#343434] transition cursor-pointer ${
              collapsed ? "justify-center" : ""
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile compact header + slide-out drawer */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between bg-white/90 backdrop-blur-sm border-b border-[#E8D8CC] px-4 py-3">
        <Link href="/">
          <NivaWordmark />
        </Link>
        <div className="flex items-center gap-2">
          {preferences?.pauseAllReminders && (
            <span className="rounded-full bg-[#E8D8CC] px-2.5 py-1 text-[11px] font-medium text-[#343434]">
              Paused
            </span>
          )}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="rounded-xl border border-[#E8D8CC] bg-[#F5E9E7] p-2 text-[#343434]"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>

      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#343434]/30 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw] bg-white h-full flex flex-col border-r border-[#E8D8CC] p-4">
            <div className="flex items-center justify-between pb-4 border-b border-[#E8D8CC]">
              <NivaWordmark />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-xl p-1.5 text-[#858585] hover:bg-[#F5E9E7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium ${
                      active
                        ? "bg-[#ECC5C6]/65 text-[#343434]"
                        : "text-[#858585] hover:bg-[#F5E9E7]"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={handleSignOut}
              className="flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-sm text-[#858585] hover:bg-[#F5E9E7]"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {preferences?.pauseAllReminders && (
          <div className="bg-[#E8D8CC]/70 border-b border-[#E8D8CC] px-4 sm:px-8 py-2 flex items-center justify-between gap-3 text-xs text-[#343434]">
            <span>
              All reminders are paused right now. Take all the quiet space you need.
            </span>
            <button
              type="button"
              onClick={() => togglePauseAll(false)}
              className="rounded-full bg-white px-3 py-1 font-medium border border-[#D9A6AA] hover:bg-[#ECC5C6]/40 transition cursor-pointer shrink-0"
            >
              Resume reminders
            </button>
          </div>
        )}

        {activeReminder && (
          <div className="mx-4 sm:mx-8 mt-4 rounded-2xl bg-white border border-[#D9A6AA] p-4 shadow-sm flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <NivaMascot size={36} mood="encouraging" />
              <div>
                <p className="text-sm font-semibold text-[#343434]">{activeReminder.title}</p>
                <p className="text-xs text-[#858585]">{activeReminder.body}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Link
                href="/focus"
                onClick={dismissReminder}
                className="rounded-xl bg-[#A8B8A0]/35 px-3 py-1.5 text-xs font-medium text-[#343434] hover:bg-[#A8B8A0]/50"
              >
                5-min start
              </Link>
              <button
                type="button"
                onClick={dismissReminder}
                className="rounded-xl px-2.5 py-1.5 text-xs text-[#858585] hover:bg-[#F5E9E7] cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
