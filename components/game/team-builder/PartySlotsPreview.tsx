"use client";

import React, { useMemo, useState } from "react";
import { TYPE_STYLES, DEFAULT_STYLE } from "@/styles/type_styles";
import { PokemonActionModal, type PokemonMoveOption } from "./PokemonActionModal";
import { PokeballWatermark } from "./PokeballWatermark";
import type { PokemonMoveSummary, PokemonStats } from "@/game/pokemon/Pokemon";

export interface PokemonSprites {
    front_default: string;
}

export interface SelectablePokemon {
    id: string | number;
    name: string;
    species: string;
    types: string[];
    spriteUrl: string;
    sprites: PokemonSprites;
    getSprites: () => PokemonSprites;
    stats: PokemonStats;
    moves: PokemonMoveSummary[];
}

interface PartySlotsPreviewProps {
    title: string;
    accentClass: string;
    side: "player" | "enemy";
    selectedTeam: SelectablePokemon[];
    teamMoves: PokemonMoveOption[][];
    maxSlots: number;
    generation: number;
    onEmptySlotClick: (index: number) => void;
    onRemoveAt: (index: number) => void;
    onUpdateMovesAt: (index: number, moves: PokemonMoveOption[]) => void;
}

const EMPTY_SPRITES: PokemonSprites = {
    front_default: "",
};

const EMPTY_STATS: PokemonStats = {
    hp: 0,
    attack: 0,
    defense: 0,
    specialAttack: 0,
    specialDefense: 0,
    speed: 0,
};

const EMPTY_POKEMON: SelectablePokemon = {
    id: 0,
    name: "",
    getSprites: () => EMPTY_SPRITES,
    sprites: EMPTY_SPRITES,
    species: "",
    types: [],
    moves: [],
    spriteUrl: "",
    stats: EMPTY_STATS,
};

const EMPTY_MOVE_IDS: string[] = [];

function isValidPokemon(poke: SelectablePokemon): boolean {
    return typeof poke.name === "string" && poke.name.trim().length > 0;
}

function getSlotSprite(poke: SelectablePokemon): string {
    if (!isValidPokemon(poke)) {
        return "";
    }

    if (typeof poke.spriteUrl === "string" && poke.spriteUrl.trim().length > 0) {
        return poke.spriteUrl.trim();
    }

    if (
        typeof poke.sprites === "object" &&
        poke.sprites !== null &&
        typeof poke.sprites.front_default === "string" &&
        poke.sprites.front_default.trim().length > 0
    ) {
        return poke.sprites.front_default.trim();
    }

    if (typeof poke.getSprites === "function") {
        try {
            const sprites = poke.getSprites();
            if (
                typeof sprites === "object" &&
                sprites !== null &&
                typeof sprites.front_default === "string" &&
                sprites.front_default.trim().length > 0
            ) {
                return sprites.front_default.trim();
            }
        } catch {
            return "";
        }
    }

    return "";
}

function getSideSlotStyles(isEnemy: boolean) {
    if (isEnemy) {
        return {
            accentHex: "#fb7185",
            emptySlotClass: "hover:border-rose-400/70 focus-visible:ring-rose-400",
            filledCardClass: "border-rose-500/35 hover:border-rose-400",
            summaryBadgeClass:
                "border-rose-400/40 bg-rose-500/20 text-rose-100 group-hover:border-rose-300 group-hover:bg-rose-500/30 group-hover:text-white",
        };
    }

    return {
        accentHex: "#38bdf8",
        emptySlotClass: "hover:border-sky-400/70 focus-visible:ring-sky-400",
        filledCardClass: "border-sky-500/35 hover:border-sky-400",
        summaryBadgeClass:
            "border-sky-400/40 bg-sky-500/20 text-sky-100 group-hover:border-sky-300 group-hover:bg-sky-500/30 group-hover:text-white",
    };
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
    const [selectedSlotIndex, setSelectedSlotIndex] = useState(-1);

    const hasSelectedSlot =
        selectedSlotIndex >= 0 && selectedSlotIndex < selectedTeam.length;
    const inspectedPoke = hasSelectedSlot
        ? selectedTeam[selectedSlotIndex]
        : EMPTY_POKEMON;

    const initialMoveIds = useMemo(() => {
        if (!hasSelectedSlot) return EMPTY_MOVE_IDS;
        const slotMoves =
            selectedSlotIndex >= 0 && selectedSlotIndex < teamMoves.length
                ? teamMoves[selectedSlotIndex]
                : [];
        if (!Array.isArray(slotMoves)) return EMPTY_MOVE_IDS;

        const ids: string[] = [];
        for (let i = 0; i < slotMoves.length; i += 1) {
            const moveId = slotMoves[i].id.trim();
            if (moveId.length > 0) {
                ids.push(moveId);
            }
        }
        return ids;
    }, [hasSelectedSlot, selectedSlotIndex, teamMoves]);

    function handleConfirmUpdateSlot(
        _targetSide: "player" | "enemy",
        idx: number,
        moves: PokemonMoveOption[]
    ) {
        onUpdateMovesAt(idx, moves);
    }

    function handleConfirmAdd(
        _pokemon: SelectablePokemon,
        _selectedMoves: PokemonMoveOption[]
    ) {
        setSelectedSlotIndex(-1);
    }

    const styles = getSideSlotStyles(side === "enemy");
    const resolvedMaxSlots = maxSlots > 0 ? maxSlots : 6;
    const slotNodes: React.ReactNode[] = [];

    for (let idx = 0; idx < resolvedMaxSlots; idx += 1) {
        const poke =
            idx < selectedTeam.length ? selectedTeam[idx] : EMPTY_POKEMON;

        if (!isValidPokemon(poke)) {
            slotNodes.push(
                <button
                    key={`empty-slot-${idx}`}
                    type="button"
                    onClick={() => onEmptySlotClick(idx)}
                    title={`Adicionar Pokémon no Slot ${idx + 1}`}
                    className={`setup-slot group flex min-h-36 w-full cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-950/60 p-4 text-center transition-all duration-150 hover:-translate-y-0.5 hover:bg-slate-900/80 focus-visible:ring-2 focus-visible:outline-none ${styles.emptySlotClass}`}
                >
                    <PokeballWatermark
                        topColor={styles.accentHex}
                        className="mb-2 h-10 w-10 text-slate-600/50 transition-transform duration-150 group-hover:scale-105 group-hover:text-slate-400"
                    />
                    <span className="text-sm font-bold text-slate-400 transition-colors group-hover:text-slate-300">
                        Slot {idx + 1}
                    </span>
                    <span className="mt-1 text-xs font-medium text-slate-500 opacity-80 transition-opacity group-hover:opacity-100">
                        + Escolher Pokémon
                    </span>
                </button>
            );
            continue;
        }

        const spriteUrl = getSlotSprite(poke);

        slotNodes.push(
            <div
                key={`${String(poke.id)}-${poke.name}-${idx}`}
                className={`setup-slot relative flex min-h-36 w-full flex-col items-center justify-between gap-1 rounded-xl border bg-linear-to-b from-slate-800 to-slate-900 px-2 py-3 text-center shadow-sm transition-all duration-150 ${styles.filledCardClass}`}
            >
                <button
                    type="button"
                    onClick={() => onRemoveAt(idx)}
                    title="Remover Pokémon deste slot"
                    aria-label={`Remover ${poke.name}`}
                    className="absolute top-2 right-2 z-10 cursor-pointer rounded-md border border-slate-700/80 bg-slate-900/85 px-2 py-0.5 text-xs font-bold text-slate-400 transition hover:border-rose-400/60 hover:bg-rose-500/20 hover:text-rose-200"
                >
                    ×
                </button>

                <button
                    type="button"
                    onClick={() => setSelectedSlotIndex(idx)}
                    title="Clique para abrir o sumário e editar golpes"
                    className="group flex w-full flex-1 cursor-pointer flex-col items-center justify-between gap-1 focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:outline-none"
                >
                    {spriteUrl.length > 0 ? (
                        <img
                            src={spriteUrl}
                            alt={poke.name}
                            className="setup-sprite h-24 w-24 shrink-0 object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.5)] transition-transform duration-150 group-hover:scale-105"
                        />
                    ) : null}

                    <div className="flex w-full flex-col items-center gap-2">
                        <span className="block w-full truncate text-sm leading-tight font-bold text-white capitalize">
                            {poke.name}
                        </span>
                        <div className="flex flex-wrap justify-center gap-1">
                            {poke.types.map((type) => (
                                <span key={type} className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${(TYPE_STYLES[type.trim().toLowerCase()] ?? DEFAULT_STYLE).badge}`}>{type}</span>
                            ))}
                        </div>
                        <span
                            className={`inline-flex items-center rounded-md border px-3.5 py-1.5 text-sm leading-normal font-semibold transition-colors ${styles.summaryBadgeClass}`}
                        >
                            Sumário
                        </span>
                    </div>
                </button>
            </div>
        );
    }

    return (
        <div className="setup-party rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="mb-3.5 flex items-center justify-between">
                <h3
                    className={`text-sm font-bold tracking-wider uppercase ${accentClass}`}
                >
                    {title}
                </h3>
                <span className="text-lg font-semibold text-slate-400">
                    {selectedTeam.length}/{resolvedMaxSlots}
                </span>
            </div>

            <div className="mb-4 flex gap-1" aria-hidden="true">
                {Array.from({ length: resolvedMaxSlots }, (_, index) => (
                    <span key={index} className="h-1 flex-1 rounded-full bg-slate-800" style={index < selectedTeam.length ? { backgroundColor: styles.accentHex } : undefined} />
                ))}
            </div>
            <div className="setup-slots grid grid-cols-2 gap-2 sm:grid-cols-3">{slotNodes}</div>

            <PokemonActionModal
                pokemon={inspectedPoke}
                targetSide={side}
                isTeamFull={selectedTeam.length >= resolvedMaxSlots}
                slotIndex={selectedSlotIndex}
                initialMoveIds={initialMoveIds}
                generation={generation}
                onClose={() => setSelectedSlotIndex(-1)}
                onConfirmAdd={handleConfirmAdd}
                onConfirmUpdateSlot={handleConfirmUpdateSlot}
            />
        </div>
    );
}