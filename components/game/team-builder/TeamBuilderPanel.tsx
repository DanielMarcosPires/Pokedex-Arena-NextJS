"use client";

import { useState } from "react";
import type { PokemonStats } from "@/game/pokemon/Pokemon";
import { PartySlotsPreview, type SelectablePokemon } from "./PartySlotsPreview";
import { PokemonActionModal, type PokemonMoveOption } from "./PokemonActionModal";
import { PokemonPickerModal } from "./PokemonPickerModal";

interface TeamBuilderPanelProps {
    pool: SelectablePokemon[];
    playerTeam: SelectablePokemon[];
    enemyTeam: SelectablePokemon[];
    playerMovesBySlot: PokemonMoveOption[][];
    enemyMovesBySlot: PokemonMoveOption[][];
    generation: number;
    minimumTeamSize: number;
    maxSlots: number;
    onlineMode: boolean;
    onlineReady: boolean;
    startingBattle: boolean;
    onAddPokemon: (
        target: "player" | "enemy",
        pokemon: SelectablePokemon,
        selectedMoves: PokemonMoveOption[]
    ) => void;
    onRemovePokemon: (target: "player" | "enemy", index: number) => void;
    onUpdateMoves: (
        target: "player" | "enemy",
        index: number,
        moves: PokemonMoveOption[]
    ) => void;
    onRandomizeOne: (target: "player" | "enemy") => void;
    onClearTeam: (target: "player" | "enemy") => void;
    onStartBattle: () => void;
}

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
    getSprites: () => ({ front_default: "" }),
    sprites: { front_default: "" },
    species: "",
    types: [],
    spriteUrl: "",
    stats: EMPTY_STATS,
    moves: []
};

const EMPTY_MOVE_IDS: string[] = [];

function resolvePrimaryActionLabel(params: {
    startingBattle: boolean;
    onlineMode: boolean;
    onlineReady: boolean;
}): string {
    if (params.startingBattle) return "Carregando...";
    if (!params.onlineMode) return "Iniciar Batalha";
    return params.onlineReady ? "Desfazer confirmação" : "Confirmar time";
}

export function TeamBuilderPanel({
    pool,
    playerTeam,
    enemyTeam,
    playerMovesBySlot,
    enemyMovesBySlot,
    generation = 9,
    minimumTeamSize = 1,
    maxSlots = 6,
    onlineMode = false,
    onlineReady = false,
    startingBattle,
    onAddPokemon,
    onRemovePokemon,
    onUpdateMoves,
    onRandomizeOne,
    onClearTeam,
    onStartBattle,
}: TeamBuilderPanelProps) {
    const [targetSide, setTargetSide] = useState<"player" | "enemy">("player");
    const [pickerOpen, setPickerOpen] = useState(false);
    const [pickerKey, setPickerKey] = useState(0);
    const [inspectedPokemon, setInspectedPokemon] = useState<SelectablePokemon>(EMPTY_POKEMON);

    const hasInspectedPokemon = inspectedPokemon.name.trim().length > 0;
    const effectiveSide: "player" | "enemy" = onlineMode ? "player" : targetSide;
    const activeTeam = effectiveSide === "player" ? playerTeam : enemyTeam;
    const isTeamFull = activeTeam.length >= maxSlots;

    const hasRequiredTeams = onlineMode
        ? playerTeam.length >= minimumTeamSize
        : playerTeam.length >= minimumTeamSize && enemyTeam.length >= minimumTeamSize;
    const canStart = hasRequiredTeams && !startingBattle;

    function openSlotPicker(side: "player" | "enemy") {
        const sideToUse: "player" | "enemy" = onlineMode ? "player" : side;
        const sideTeam = sideToUse === "player" ? playerTeam : enemyTeam;
        if (sideTeam.length >= maxSlots || pool.length === 0) return;

        setTargetSide(sideToUse);
        setInspectedPokemon(EMPTY_POKEMON);
        setPickerKey((prev) => prev + 1);
        setPickerOpen(true);
    }

    function closeAllModals() {
        setPickerOpen(false);
        setInspectedPokemon(EMPTY_POKEMON);
    }

    const primaryActionLabel = resolvePrimaryActionLabel({
        startingBattle,
        onlineMode,
        onlineReady,
    });

    return (
        <div className="setup-builder w-full space-y-4 text-slate-100">
            <div className="setup-builder-toolbar flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-4">
                <div>
                    <h2 className="text-base font-bold text-white sm:text-lg">
                        Preparação da Batalha
                    </h2>
                    <p className="text-xs text-slate-400">
                        Clique em um slot vazio para escolher um Pokémon e configurar seus golpes.
                    </p>
                    {minimumTeamSize > 1 ? (
                        <p className="mt-1 text-xs text-amber-300">
                            O formato de dupla exige pelo menos {minimumTeamSize} Pokémon por equipe.
                        </p>
                    ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {!onlineMode ? (
                        <>
                            <button
                                type="button"
                                onClick={() => setTargetSide("player")}
                                className={`rounded-md px-3 py-2 text-xs font-semibold transition ${
                                    targetSide === "player"
                                        ? "bg-sky-500 text-slate-950"
                                        : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                                }`}
                            >
                                Seu Time ({playerTeam.length}/{maxSlots})
                            </button>

                            <button
                                type="button"
                                onClick={() => setTargetSide("enemy")}
                                className={`rounded-md px-3 py-2 text-xs font-semibold transition ${
                                    targetSide === "enemy"
                                        ? "bg-rose-500 text-slate-950"
                                        : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                                }`}
                            >
                                Adversário ({enemyTeam.length}/{maxSlots})
                            </button>
                        </>
                    ) : null}

                    <button
                        type="button"
                        disabled={isTeamFull || pool.length === 0}
                        onClick={() => onRandomizeOne(effectiveSide)}
                        className="rounded-md border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        Sortear Aleatório
                    </button>

                    <button
                        type="button"
                        disabled={activeTeam.length === 0}
                        onClick={() => onClearTeam(effectiveSide)}
                        className="rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        Limpar
                    </button>

                    <button
                        type="button"
                        disabled={!canStart}
                        onClick={onStartBattle}
                        className="rounded-lg bg-sky-400 px-5 py-3 text-sm font-bold text-slate-950 transition hover:bg-sky-300 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        {primaryActionLabel}
                    </button>
                </div>
            </div>

            <div className={`setup-teams grid grid-cols-1 gap-4 ${onlineMode ? "" : "lg:grid-cols-2"}`}>
                <PartySlotsPreview
                    title="Seu Time"
                    accentClass="text-sky-300"
                    side="player"
                    selectedTeam={playerTeam}
                    teamMoves={playerMovesBySlot}
                    generation={generation}
                    maxSlots={maxSlots}
                    onEmptySlotClick={() => openSlotPicker("player")}
                    onRemoveAt={(idx) => onRemovePokemon("player", idx)}
                    onUpdateMovesAt={(idx, moves) => onUpdateMoves("player", idx, moves)}
                />
                {!onlineMode ? (
                    <PartySlotsPreview
                        title="Time Adversário"
                        accentClass="text-rose-300"
                        side="enemy"
                        selectedTeam={enemyTeam}
                        teamMoves={enemyMovesBySlot}
                        generation={generation}
                        maxSlots={maxSlots}
                        onEmptySlotClick={() => openSlotPicker("enemy")}
                        onRemoveAt={(idx) => onRemovePokemon("enemy", idx)}
                        onUpdateMovesAt={(idx, moves) => onUpdateMoves("enemy", idx, moves)}
                    />
                ) : null}
            </div>

            <PokemonPickerModal
                key={pickerKey}
                isOpen={pickerOpen && !hasInspectedPokemon}
                side={effectiveSide}
                pool={pool}
                onSelect={(poke) => setInspectedPokemon(poke)}
                onClose={closeAllModals}
            />

            <PokemonActionModal
                pokemon={inspectedPokemon}
                targetSide={effectiveSide}
                isTeamFull={isTeamFull}
                slotIndex={-1}
                initialMoveIds={EMPTY_MOVE_IDS}
                generation={generation}
                onClose={closeAllModals}
                onConfirmAdd={(poke, chosenMoves) => {
                    onAddPokemon(effectiveSide, poke, chosenMoves);
                    closeAllModals();
                }}
                onConfirmUpdateSlot={(side, idx, chosenMoves) => {
                    onUpdateMoves(side, idx, chosenMoves);
                    closeAllModals();
                }}
            />
        </div>
    );
}