"use client";

import React from "react";
import {
    formatMeta,
    getCategoryStyle,
    getMoveTheme,
    type PokemonMoveOption,
} from "./pokemonModalHelpers";

export function MoveBadges({ move }: { move: PokemonMoveOption }) {
    const cat = getCategoryStyle(move.category);
    const elem = getMoveTheme(move);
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
                {move.type || "normal"}
            </span>
        </div>
    );
}

export const MoveCard = React.memo(function MoveCard({
    move,
    isChecked,
    disabled,
    onToggle,
}: {
    move: PokemonMoveOption;
    isChecked: boolean;
    disabled: boolean;
    onToggle: (id: string) => void;
}) {
    const theme = getMoveTheme(move);
    return (
        <button
            type="button"
            disabled={disabled}
            onClick={() => onToggle(move.id)}
            style={{ contentVisibility: "auto", containIntrinsicSize: "0 104px" }}
            className={`flex min-h-24 flex-col justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${theme.border} ${theme.cardSelectedBg} ${isChecked ? "ring-1 ring-sky-400/90" : ""
                } disabled:cursor-not-allowed disabled:opacity-45`}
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
            {move.terrainEffect && (
                <span className="inline-block w-fit rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-lg font-semibold text-amber-300">
                    Terreno: {move.terrainEffect}
                </span>
            )}
            {move.description && (
                <p className="line-clamp-6 text-lg leading-relaxed text-slate-300/85">
                    {move.description}
                </p>
            )}
        </button>
    );
});