"use client";

import React from "react";
import { getMoveTerrainEffect } from "@/game/battle/simulator/moveTerrain";
import { learningMethodLabel, type MoveLearningSource } from "@/game/pokemon/moveLearningMethods";
import {
    formatMeta,
    getCategoryStyle,
    getMoveTheme,
    type PokemonMoveOption,
} from "./typescript/pokemonModalHelpers";

const DEFAULT_MOVE_TYPE = "normal";

function resolveMoveTypeLabel(rawType: string): string {
    const trimmed = rawType.trim();
    return trimmed.length > 0 ? trimmed : DEFAULT_MOVE_TYPE;
}

export function MoveBadges({ move }: { move: PokemonMoveOption }) {
    const cat = getCategoryStyle(move.category);
    const elem = getMoveTheme(move);
    const moveTypeLabel = resolveMoveTypeLabel(move.type);

    return (
        <div className="flex shrink-0 items-center gap-1.5">
            <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-sm font-bold tracking-wide ${cat.cls}`}
            >
                {cat.label}
            </span>
            <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-sm font-bold uppercase tracking-wide ${elem.badge}`}
            >
                {moveTypeLabel}
            </span>
        </div>
    );
}

export const MoveCard = React.memo(function MoveCard({
    move,
    learningSources,
    generation,
    isChecked,
    disabled,
    onToggle,
}: {
    move: PokemonMoveOption;
    learningSources?: readonly MoveLearningSource[];
    generation?: number;
    isChecked: boolean;
    disabled: boolean;
    onToggle: (id: string) => void;
}) {
    const theme = getMoveTheme(move);
    const terrainText = getMoveTerrainEffect(move.name, generation ?? 9)?.label ?? "";
    const descriptionText = move.description.trim();
    const checkedRingClass = isChecked ? "ring-1 ring-sky-400/90" : "";

    return (
        <button
            type="button"
            disabled={disabled}
            onClick={() => onToggle(move.id)}
            style={{ contentVisibility: "auto", containIntrinsicSize: "0 140px" }}
            className={`flex min-h-24 flex-col justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${theme.border} ${theme.cardSelectedBg} ${checkedRingClass} disabled:cursor-not-allowed disabled:opacity-45`}
        >
            <div className="flex w-full items-center justify-between gap-2">
                <span className="truncate text-xl font-bold capitalize text-white">
                    {move.name}
                </span>
                <MoveBadges move={move} />
            </div>
            <div className="flex w-full items-center justify-between gap-2 text-sm text-slate-300">
                <span>{formatMeta(move)}</span>
                <span className="ml-auto font-semibold text-sky-200">
                    {isChecked ? "Selecionado" : "Escolher"}
                </span>
            </div>
            {learningSources && learningSources.length > 0 ? (
                <div className="flex flex-wrap gap-1.5" aria-label="Métodos de aprendizado">
                    {learningSources.map(({ method, generations }) => {
                        const label = learningMethodLabel(method);
                        const latestGeneration = generations[generations.length - 1];
                        const historical = generation !== undefined && latestGeneration !== undefined &&
                            latestGeneration < generation;
                        const tone = method === "tm"
                            ? "border-sky-400/35 bg-sky-500/15 text-sky-200"
                            : method === "hm"
                                ? "border-amber-400/35 bg-amber-500/15 text-amber-200"
                                : method === "tr"
                                    ? "border-violet-400/35 bg-violet-500/15 text-violet-200"
                                    : "border-slate-600 bg-slate-900/60 text-slate-200";
                        return (
                            <span
                                key={method}
                                title={generations.length > 0 ? `${label} — gerações ${generations.join(", ")}` : label}
                                className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${tone}`}
                            >
                                {label}{historical ? ` · G${latestGeneration}` : ""}
                            </span>
                        );
                    })}
                </div>
            ) : null}
            {terrainText.length > 0 ? (
                <span className="inline-block w-fit rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-lg font-semibold text-amber-300">
                    Terreno: {terrainText}
                </span>
            ) : (
                <></>
            )}
            {descriptionText.length > 0 ? (
                <p className="line-clamp-6 text-lg leading-relaxed text-slate-300/85">
                    {descriptionText}
                </p>
            ) : (
                <></>
            )}
        </button>
    );
});
