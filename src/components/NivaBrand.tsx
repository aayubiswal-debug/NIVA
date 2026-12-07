"use client";

import React from "react";

export function NivaMascot({
  mood = "calm",
  size = 48,
}: {
  mood?: "calm" | "encouraging" | "focus" | "resting";
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      {/* Gentle sage sprout */}
      <path
        d="M32 14C32 9 36 5 41 6C41 11 37 14 32 14Z"
        fill="#A8B8A0"
        stroke="#343434"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M32 14C32 10 28 7 24 8C24 12 28 14 32 14Z"
        fill="#ECC5C6"
        stroke="#343434"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {/* Soft rounded companion body */}
      <path
        d="M14 36C14 23.5 22 15 32 15C42 15 50 23.5 50 36C50 47.5 42.5 54 32 54C21.5 54 14 47.5 14 36Z"
        fill="#FFFFFF"
        stroke="#D9A6AA"
        strokeWidth="2"
      />
      {/* Soft blush cheeks */}
      <ellipse cx="22.5" cy="37.5" rx="3.4" ry="2.1" fill="#ECC5C6" />
      <ellipse cx="41.5" cy="37.5" rx="3.4" ry="2.1" fill="#ECC5C6" />

      {/* Eyes */}
      {mood === "resting" ? (
        <>
          <path d="M23 32.5C24.2 34 26.2 34 27.4 32.5" stroke="#343434" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M36.6 32.5C37.8 34 39.8 34 41 32.5" stroke="#343434" strokeWidth="1.8" strokeLinecap="round" />
        </>
      ) : mood === "focus" ? (
        <>
          <circle cx="25.2" cy="32.5" r="2" fill="#343434" />
          <circle cx="38.8" cy="32.5" r="2" fill="#343434" />
        </>
      ) : (
        <>
          <circle cx="25.2" cy="32.5" r="2.1" fill="#343434" />
          <circle cx="38.8" cy="32.5" r="2.1" fill="#343434" />
          <circle cx="25.9" cy="31.7" r="0.65" fill="#FFFFFF" />
          <circle cx="39.5" cy="31.7" r="0.65" fill="#FFFFFF" />
        </>
      )}

      {/* Gentle smile */}
      {mood === "encouraging" ? (
        <path
          d="M28 38.5C29.5 41 34.5 41 36 38.5"
          stroke="#343434"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      ) : (
        <path
          d="M29 38.5C30.4 40 33.6 40 35 38.5"
          stroke="#343434"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

export function NivaWordmark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F5E9E7] border border-[#E8D8CC]">
        <NivaMascot size={34} mood="calm" />
      </div>
      {!compact && (
        <div className="leading-tight">
          <span className="font-editorial text-xl font-semibold tracking-[0.14em] text-[#343434]">
            NIVA
          </span>
          <p className="text-[11px] text-[#858585]">everyday companion</p>
        </div>
      )}
    </div>
  );
}
