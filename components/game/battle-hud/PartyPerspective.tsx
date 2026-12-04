"use client";

import type { ReactNode } from "react";
import { toFrontSpriteUrl } from "./types";
import type { PartySlotSummary } from "@/game/battle/BattleStats";

export interface PartySwitchControl {
    canSwitch: boolean;
    isSwitching: boolean;
    onSwitchPokemon: (slotIndex: number) => void;
}

export interface PartyPerspectiveProps {
    side: "player" | "enemy";
    party: PartySlotSummary[];
    spriteMode: "front" | "back";
    switchControl: PartySwitchControl;
    className: string;
    children: ReactNode;
}

function getSpriteUrl(src: string, spriteMode: "front" | "back"): string {
    if (!src) return "";
    return spriteMode === "front" ? toFrontSpriteUrl(src) : src;
}

function getHpRatio(slot: PartySlotSummary): number {
    if (slot.fainted || slot.maxHp <= 0) return 0;
    return Math.max(0, Math.min(1, slot.currentHp / slot.maxHp));
}

function renderHpBar(slot: PartySlotSummary) {
    if (slot.fainted) {
        return <div className="mt-1 h-1.5 w-full overflow-hidden rounded bg-slate-800" />;
    }

    const ratio = getHpRatio(slot);
    let barColor = "bg-emerald-500";
    if (ratio <= 0.2) {
        barColor = "bg-rose-500";
    } else if (ratio <= 0.5) {
        barColor = "bg-amber-400";
    }

    return (
        <div className="mt-1 h-1.5 w-full overflow-hidden rounded bg-slate-950/80">
            <div
                className={`h-full transition-all ${barColor}`}
                style={{ width: `${ratio * 100}%` }}
            />
        </div>
    );
}

function getSlotStyle(
    slot: PartySlotSummary,
    side: "player" | "enemy",
    isSwitching: boolean
): string {
    if (slot.fainted) {
        return "border-slate-800 bg-slate-950/60 text-slate-500 opacity-50";
    }
    if (side === "enemy") {
        if (slot.isActive) {
            return "border-rose-400/70 bg-rose-500/15 text-rose-100";
        }
        return "border-slate-700/80 bg-slate-800/70 text-slate-300";
    }
    if (slot.isActive) {
        return "border-sky-400 bg-sky-500/20 text-sky-100";
    }
    if (isSwitching) {
        return "border-amber-400/70 bg-amber-500/10 text-amber-100 hover:border-amber-300";
    }
    return "border-slate-700 bg-slate-800 text-slate-200 hover:border-sky-400/70";
}

function SlotContent({
    slot,
    isPlayer,
    spriteMode,
}: {
    slot: PartySlotSummary;
    isPlayer: boolean;
    spriteMode: "front" | "back";
}) {
    const spriteUrl = getSpriteUrl(slot.spriteUrl, spriteMode);
    const showActiveBadge = slot.isActive && !slot.fainted;
    const badgeTone = isPlayer
        ? "bg-sky-400/20 text-sky-300"
        : "bg-rose-400/20 text-rose-300";

    return (
        <>
            {spriteUrl ? (
                <img
                    src={spriteUrl}
                    alt={slot.name}
                    className="h-12 w-12 shrink-0 object-contain sm:h-14 sm:w-14 xl:h-28 xl:w-28"
                />
            ) : null}
            <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                    <span className="truncate font-medium">{slot.name}</span>
                    {showActiveBadge ? (
                        <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${badgeTone}`}
                        >
                            ATIVO
                        </span>
                    ) : null}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                    {slot.fainted
                        ? "Desmaiado"
                        : `HP ${slot.currentHp}/${slot.maxHp}`}
                </div>
                {renderHpBar(slot)}
            </div>
        </>
    );
}

export function PartyPerspective({
    side,
    party,
    spriteMode = "front",
    switchControl,
    className = "",
    children,
}: PartyPerspectiveProps) {
    const isPlayer = side === "player";
    const isSwitching = isPlayer ? Boolean(switchControl?.isSwitching) : false;
    const canSwitch = isPlayer && isSwitching && Boolean(switchControl?.canSwitch);
    const aliveCount = party.filter((p) => !p.fainted).length;

    return (
        <aside
            aria-label={isPlayer ? "Sua equipe" : "Equipe do oponente"}
            className={`flex flex-col justify-between rounded border border-slate-800 bg-slate-900/60 p-2.5 ${className}`}
        >
            <div>
                <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-400">
                    <span>{isPlayer ? "Sua Equipe" : "Oponente"}</span>
                    <span>
                        {aliveCount}/{party.length}
                    </span>
                </div>
                {isSwitching ? (
                    <div className="mb-2 rounded border border-amber-400/50 bg-amber-500/15 px-2 py-1 text-[11px] font-medium text-amber-200">
                        Escolha o próximo Pokémon!
                    </div>
                ) : null}
            </div>

            {children ?? (
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:flex lg:flex-1 lg:flex-col lg:gap-2">
                    {party.map((slot) => {
                        const slotClass = getSlotStyle(slot, side, isSwitching);

                        if (!isPlayer) {
                            return (
                                <div
                                    key={`enemy-slot-${slot.index}`}
                                    className={`flex items-center gap-2.5 rounded border px-2.5 py-2 text-xs ${slotClass}`}
                                >
                                    <SlotContent
                                        slot={slot}
                                        isPlayer={false}
                                        spriteMode={spriteMode}
                                    />
                                </div>
                            );
                        }

                        const disabled = !canSwitch || slot.isActive || slot.fainted;
                        return (
                            <button
                                key={`player-slot-${slot.index}`}
                                type="button"
                                disabled={disabled}
                                onClick={() => switchControl?.onSwitchPokemon?.(slot.index)}
                                className={`flex items-center gap-2.5 rounded border px-2.5 py-2 text-left text-xs transition disabled:cursor-not-allowed ${slotClass}`}
                            >
                                <SlotContent
                                    slot={slot}
                                    isPlayer={true}
                                    spriteMode={spriteMode}
                                />
                            </button>
                        );
                    })}
                </div>
            )}
        </aside>
    );
}