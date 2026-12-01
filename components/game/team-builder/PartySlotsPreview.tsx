"use client";

import { useMemo, useState } from "react";
import { PokemonActionModal, type PokemonMoveOption } from "./PokemonActionModal";

export interface SelectablePokemon {
    id?: string | number;
    name: string;
    getSprites?: () => { front_default?: string } | undefined;
    sprites?: { front_default?: string };
}

interface PartySlotsPreviewProps {
    title: string;
    accentClass: string;
    side?: "player" | "enemy";
    selectedTeam: SelectablePokemon[];
    teamMoves?: PokemonMoveOption[][];
    maxSlots?: number;
    generation?: number;
    onEmptySlotClick?: (index: number) => void;
    onRemoveAt: (index: number) => void;
    onUpdateMovesAt?: (index: number, moves: PokemonMoveOption[]) => void;
}

function getSlotSprite(poke: SelectablePokemon): string | undefined {
    return poke.getSprites?.()?.front_default ?? poke.sprites?.front_default;
}

function PokeballWatermark({
    className = "",
    topColor = "currentColor",
}: {
    className?: string;
    topColor?: string;
}) {
    return (
        <svg
            viewBox="0 0 100 100"
            aria-hidden="true"
            className={`pointer-events-none ${className}`}
        >
            <path d="M 8 50 A 42 42 0 0 1 92 50 Z" fill={topColor} fillOpacity="0.28" />
            <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" strokeWidth="5" />
            <line x1="8" y1="50" x2="38" y2="50" stroke="currentColor" strokeWidth="5" />
            <line x1="62" y1="50" x2="92" y2="50" stroke="currentColor" strokeWidth="5" />
            <circle cx="50" cy="50" r="13" fill="#0f172a" stroke="currentColor" strokeWidth="5" />
            <circle cx="50" cy="50" r="5" fill="currentColor" />
        </svg>
    );
}

export function PartySlotsPreview({
    title,
    accentClass,
    side = "player",
    selectedTeam,
    teamMoves,
    maxSlots = 6,
    generation = 9,
    onEmptySlotClick,
    onRemoveAt,
    onUpdateMovesAt,
}: PartySlotsPreviewProps) {
    const [selectedSlotIndex, setSelectedSlotIndex] = useState<number | null>(null);

    const inspectedPoke =
        selectedSlotIndex !== null ? selectedTeam[selectedSlotIndex] ?? null : null;

    const slotMovesKey =
        selectedSlotIndex !== null
            ? (teamMoves?.[selectedSlotIndex]?.map((m) => m.id).join("|") ?? "")
            : "";

    const initialMoveIds = useMemo(() => {
        if (selectedSlotIndex === null) return [];
        return teamMoves?.[selectedSlotIndex]?.map((m) => m.id) ?? [];
    }, [selectedSlotIndex, slotMovesKey, teamMoves]);

    function handleConfirmUpdateSlot(
        _targetSide: "player" | "enemy",
        idx: number,
        moves: PokemonMoveOption[]
    ) {
        onUpdateMovesAt?.(idx, moves);
    }

    const isEnemy = side === "enemy";
    const pokeballAccent = isEnemy ? "#fb7185" : "#38bdf8";

    return (
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="mb-3.5 flex items-center justify-between">
                <h3 className={`text-sm font-bold uppercase tracking-wider ${accentClass}`}>
                    {title}
                </h3>
                <span className="text-lg font-semibold text-slate-400">
                    {selectedTeam.length}/{maxSlots}
                </span>
            </div>

            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
                {Array.from({ length: maxSlots }).map((_, idx) => {
                    const poke = selectedTeam[idx];

                    if (!poke) {
                        return (
                            <button
                                key={`empty-slot-${idx}`}
                                type="button"
                                onClick={() => onEmptySlotClick?.(idx)}
                                title={`Adicionar Pokémon no Slot ${idx + 1}`}
                                className={`group flex min-h-48 w-full cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-950/60 p-4 text-center transition-all duration-150 hover:-translate-y-0.5 hover:bg-slate-900/80 focus-visible:outline-none focus-visible:ring-2 ${
                                    isEnemy
                                        ? "hover:border-rose-400/70 focus-visible:ring-rose-400"
                                        : "hover:border-sky-400/70 focus-visible:ring-sky-400"
                                }`}
                            >
                                <PokeballWatermark
                                    topColor={pokeballAccent}
                                    className="mb-2 h-10 w-10 text-slate-600/50 transition-transform duration-150 group-hover:scale-105 group-hover:text-slate-400"
                                />
                                <span className="text-base font-bold text-slate-600 transition-colors group-hover:text-slate-300">
                                    Slot {idx + 1}
                                </span>
                                <span className="mt-1 text-xs font-medium text-slate-500 opacity-80 transition-opacity group-hover:opacity-100">
                                    + Escolher Pokémon
                                </span>
                            </button>
                        );
                    }

                    const spriteUrl = getSlotSprite(poke);

                    return (
                        <div
                            key={`${poke.id ?? poke.name}-${idx}`}
                            className={`relative flex min-h-48 w-full flex-col items-center justify-between gap-3 rounded-xl border bg-linear-to-b from-slate-800 to-slate-900 px-4 py-4 text-center shadow-sm transition-all duration-150 ${
                                isEnemy
                                    ? "border-rose-500/35 hover:border-rose-400"
                                    : "border-sky-500/35 hover:border-sky-400"
                            }`}
                        >
                            <button
                                type="button"
                                onClick={() => onRemoveAt(idx)}
                                title="Remover Pokémon deste slot"
                                aria-label={`Remover ${poke.name}`}
                                className="absolute right-2 top-2 z-10 cursor-pointer rounded-md border border-slate-700/80 bg-slate-900/85 px-2 py-0.5 text-xs font-bold text-slate-400 transition hover:border-rose-400/60 hover:bg-rose-500/20 hover:text-rose-200"
                            >
                                ×
                            </button>

                            <button
                                type="button"
                                onClick={() => setSelectedSlotIndex(idx)}
                                title="Clique para abrir o sumário e editar golpes"
                                className="group flex w-full flex-1 cursor-pointer flex-col items-center justify-between gap-3 focus-visible:outline-none"
                            >
                                {spriteUrl && (
                                    <img
                                        src={spriteUrl}
                                        alt={poke.name}
                                        style={{ width: "76px", height: "76px" }}
                                        className="shrink-0 object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.5)] transition-transform duration-150 group-hover:scale-105"
                                    />
                                )}

                                <div className="flex w-full flex-col items-center gap-2">
                                    <span className="block w-full truncate text-sm font-bold capitalize leading-tight text-white">
                                        {poke.name}
                                    </span>
                                    <span
                                        className={`inline-flex items-center rounded-md border px-3.5 py-1.5 text-sm font-semibold leading-normal transition-colors ${
                                            isEnemy
                                                ? "border-rose-400/40 bg-rose-500/20 text-rose-100 group-hover:border-rose-300 group-hover:bg-rose-500/30 group-hover:text-white"
                                                : "border-sky-400/40 bg-sky-500/20 text-sky-100 group-hover:border-sky-300 group-hover:bg-sky-500/30 group-hover:text-white"
                                        }`}
                                    >
                                        Sumário
                                    </span>
                                </div>
                            </button>
                        </div>
                    );
                })}
            </div>

            <PokemonActionModal
                pokemon={inspectedPoke}
                targetSide={side}
                generation={generation}
                isTeamFull={selectedTeam.length >= maxSlots}
                slotIndex={selectedSlotIndex}
                initialMoveIds={initialMoveIds}
                onClose={() => setSelectedSlotIndex(null)}
                onConfirmAdd={() => {}}
                onConfirmUpdateSlot={onUpdateMovesAt ? handleConfirmUpdateSlot : undefined}
            />
        </div>
    );
}