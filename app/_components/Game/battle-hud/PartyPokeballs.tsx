"use client";

import React from "react";

export type PartySlotState = "available" | "active" | "fainted" | "empty";

interface PartyPokeballsProps {
    slots: PartySlotState[];
    side?: "player" | "enemy";
}

function MiniPokeball({ state, isEnemy }: { state: PartySlotState; isEnemy: boolean }) {
    const isEmpty = state === "empty";
    const isFainted = state === "fainted";
    const isActive = state === "active";

    const topColor = isEmpty
        ? "#334155"
        : isFainted
          ? "#475569"
          : isEnemy
            ? "#fb7185"
            : "#ef4444";

    const strokeColor = isActive
        ? isEnemy
            ? "#fda4af"
            : "#7dd3fc"
        : isEmpty
          ? "#334155"
          : "#94a3b8";

    return (
        <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className={`h-4 w-4 shrink-0 transition-transform ${
                isEmpty
                    ? "opacity-35"
                    : isFainted
                      ? "opacity-45 grayscale"
                      : isActive
                        ? "scale-110 drop-shadow-[0_0_6px_rgba(125,211,252,0.55)]"
                        : "opacity-95"
            }`}
        >
            <path d="M 2 12 A 10 10 0 0 1 22 12 Z" fill={topColor} />
            <circle
                cx="12"
                cy="12"
                r="10"
                fill="none"
                stroke={strokeColor}
                strokeWidth="1.8"
            />
            <line x1="2" y1="12" x2="8.8" y2="12" stroke={strokeColor} strokeWidth="1.8" />
            <line x1="15.2" y1="12" x2="22" y2="12" stroke={strokeColor} strokeWidth="1.8" />
            <circle
                cx="12"
                cy="12"
                r="3.2"
                fill="#0f172a"
                stroke={strokeColor}
                strokeWidth="1.8"
            />
            <circle cx="12" cy="12" r="1.2" fill={isFainted ? "#64748b" : "#f8fafc"} />
        </svg>
    );
}

export function PartyPokeballs({ slots, side = "player" }: PartyPokeballsProps) {
    const normalized = Array.from({ length: 6 }, (_, i) => slots[i] ?? "empty");
    const aliveCount = normalized.filter((s) => s === "available" || s === "active").length;
    const faintedCount = normalized.filter((s) => s === "fainted").length;
    const isEnemy = side === "enemy";

    return (
        <div
            className="mt-2 flex items-center justify-between gap-2 border-t border-slate-700/60 pt-2"
            title={`${aliveCount} disponíveis · ${faintedCount} derrotados`}
        >
            <div className="flex items-center gap-1" aria-label="Estado da equipe em 6 pokébolas">
                {normalized.map((state, index) => (
                    <MiniPokeball key={index} state={state} isEnemy={isEnemy} />
                ))}
            </div>
            <span className="text-[11px] font-medium text-slate-300">
                {aliveCount} disp. · {faintedCount} derr.
            </span>
        </div>
    );
}