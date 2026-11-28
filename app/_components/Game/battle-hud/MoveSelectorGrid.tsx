"use client";

import React from "react";
import type { BattleMove } from "@/app/_game/battle/BattleRules";

interface MoveSelectorGridProps {
    moves: BattleMove[];
    selectedMoveIndex: number;
    disabled: boolean;
    onSelectMove: (index: number) => void;
}

export function MoveSelectorGrid({
    moves,
    selectedMoveIndex,
    disabled,
    onSelectMove,
}: MoveSelectorGridProps) {
    return (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {moves.map((move, index) => {
                const isSelected = index === selectedMoveIndex;
                return (
                    <button
                        key={`${move.id}-${index}`}
                        type="button"
                        disabled={disabled}
                        onClick={() => onSelectMove(index)}
                        className={`flex flex-col items-start rounded-lg border p-2.5 text-left transition ${
                            isSelected
                                ? "border-sky-400 bg-slate-800/90"
                                : "border-slate-700/80 bg-slate-800/40 hover:border-slate-500 disabled:opacity-50"
                        }`}
                    >
                        <div className="flex w-full items-center justify-between gap-2">
                            <span className="text-sm font-bold text-white">{move.name}</span>
                            <span className="rounded bg-slate-950/80 px-1.5 py-0.5 text-[11px] uppercase text-slate-300">
                                {move.type}
                            </span>
                        </div>
                        <span className="mt-1 text-xs text-slate-400">
                            {move.category === "status"
                                ? move.selfBoost
                                    ? `Boost +${move.selfBoost.stages} estágio(s)`
                                    : "Status"
                                : `Poder ${move.power ?? "-"} · Prec. ${move.accuracy ?? 100}%`}
                        </span>
                    </button>
                );
            })}
        </div>
    );
}