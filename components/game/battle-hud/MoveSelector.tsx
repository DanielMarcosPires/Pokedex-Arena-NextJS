"use client";

import {
    getEffectivenessBadge,
    getMoveEffectiveness,
    type BattleMove,
} from "@/game/battle/BattleRules";
import { getMoveTypeTheme } from "@/game/battle/Moves/MoveStyles";

interface MoveSelectorProps {
    moves: BattleMove[];
    selectedMoveIndex: number;
    enemyTypes: string[];
    disabled: boolean;
    onSelectMove: (index: number) => void;
}

export function MoveSelector({
    moves,
    selectedMoveIndex,
    enemyTypes,
    disabled,
    onSelectMove,
}: MoveSelectorProps) {
    return (
        <ul className="grid w-full grid-cols-1 gap-3 md:grid-cols-2">
            {moves.map((move, index) => {
                console.log(move)
                const isSelected = index === selectedMoveIndex;
                const multiplier = getMoveEffectiveness(move.type, enemyTypes);
                const effBadge = getEffectivenessBadge(multiplier);
                const typeTheme = getMoveTypeTheme(move.type);

                return (
                    <li key={move.id} className="w-full">
                        <button
                            type="button"
                            disabled={disabled}
                            aria-pressed={isSelected}
                            onClick={() => onSelectMove(index)}
                            className={`flex min-h-24 w-full h-full flex-col justify-between gap-2 rounded-md border p-4 text-left text-slate-100 transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                typeTheme.border
                            } ${isSelected ? typeTheme.cardSelectedBg : typeTheme.cardBg} ${
                                isSelected
                                    ? "ring-2 ring-sky-400 shadow-[0_0_0_1px_rgba(56,189,248,0.35)]"
                                    : ""
                            }`}
                        >
                            <div className="flex w-full items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="truncate text-base font-bold tracking-tight">
                                        {move.name}
                                    </div>
                                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                        <span
                                            className={`rounded border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${typeTheme.badge}`}
                                        >
                                            {move.type || "normal"}
                                        </span>
                                        {effBadge && (
                                            <span
                                                className={`rounded border px-2 py-0.5 text-[10px] font-bold tracking-wide ${effBadge.className}`}
                                            >
                                                {effBadge.label}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <span className="shrink-0 rounded bg-slate-950/75 px-2.5 py-1 text-xs font-semibold text-slate-200">
                                    {move.category === "status" && move.selfBoost
                                        ? `+${move.selfBoost.stages} EST.`
                                        : `PWR ${move.power ?? "-"}`}
                                </span>
                            </div>

                            <p className="line-clamp-2 text-xs leading-relaxed text-slate-200/90">
                                {move.description || "Golpe sem descrição disponível."}
                            </p>
                        </button>
                    </li>
                );
            })}
        </ul>
    );
}