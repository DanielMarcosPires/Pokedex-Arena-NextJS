"use client";

import React from "react";
import type { PartySlotSummary } from "@/app/_game/battle/BattleStats";

interface PartySwitcherGridProps {
    party: PartySlotSummary[];
    canSwitch: boolean;
    onSwitchPokemon: (slotIndex: number) => void;
}

export function PartySwitcherGrid({
    party,
    canSwitch,
    onSwitchPokemon,
}: PartySwitcherGridProps) {
    return (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {party.map((slot) => {
                const isDisabled = !canSwitch || slot.fainted || slot.isActive;

                return (
                    <button
                        key={slot.index}
                        type="button"
                        disabled={isDisabled}
                        onClick={() => onSwitchPokemon(slot.index)}
                        className={`flex flex-col justify-between rounded-lg border p-2 text-left transition ${
                            slot.isActive
                                ? "border-emerald-500/60 bg-emerald-950/30"
                                : slot.fainted
                                    ? "border-rose-900/50 bg-rose-950/20 opacity-50"
                                    : "border-slate-700 bg-slate-800/60 hover:border-amber-400 disabled:opacity-50"
                        }`}
                    >
                        <div className="flex items-center gap-2">
                            {slot.spriteUrl && (
                                <img
                                    src={slot.spriteUrl}
                                    alt={slot.name}
                                    className="h-9 w-9 object-contain"
                                />
                            )}
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-bold text-white">{slot.name}</p>
                                <p className="text-[11px] text-slate-300">
                                    HP {slot.currentHp}/{slot.maxHp}
                                </p>
                            </div>
                        </div>

                        <span className="mt-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                            {slot.isActive
                                ? "Em campo"
                                : slot.fainted
                                    ? "Nocauteado"
                                    : "Selecionar"}
                        </span>
                    </button>
                );
            })}
        </div>
    );
}