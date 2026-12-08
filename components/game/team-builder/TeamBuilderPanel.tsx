"use client";

import { useState, type ReactNode } from "react";
import type { PokemonStats } from "@/game/pokemon/Pokemon";
import { PartySlotsPreview, type SelectablePokemon } from "./PartySlotsPreview";
import { PokemonActionModal, type PokemonMoveOption } from "./PokemonActionModal";
import { PokemonPickerModal } from "./PokemonPickerModal";

interface TeamBuilderPanelProps {
    rulesControls?: ReactNode;
    onToggleOnlineLobby?: () => void;
    onlineLobbyOpen?: boolean;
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
    rulesControls,
    onToggleOnlineLobby,
    onlineLobbyOpen,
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
            <div className={`setup-three-columns ${onlineMode ? "setup-connected" : ""}`}>
                <section className="setup-side">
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
                <div className="setup-side-actions">
                    <button type="button" disabled={playerTeam.length >= maxSlots || !pool.length} onClick={() => onRandomizeOne("player")}>Randomizar</button>
                    <button type="button" disabled={!playerTeam.length} onClick={() => onClearTeam("player")}>Limpar</button>
                </div>
                </section>
                <section className="setup-center">
                    {rulesControls}
                    <button type="button" disabled={!canStart} onClick={onStartBattle} className="rounded-lg bg-sky-400 p-3 text-sm font-bold text-slate-950 disabled:opacity-40">{primaryActionLabel}</button>
                    {!onlineMode && <button type="button" onClick={onToggleOnlineLobby} aria-expanded={onlineLobbyOpen} className="rounded-lg border border-violet-500 bg-violet-950/40 p-3 text-sm font-bold text-violet-200">{onlineLobbyOpen ? "Fechar sala online" : "Sala online"}</button>}
                </section>
                {!onlineMode ? (
                    <section className="setup-side">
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
                    <div className="setup-side-actions">
                        <button type="button" disabled={enemyTeam.length >= maxSlots || !pool.length} onClick={() => onRandomizeOne("enemy")}>Randomizar</button>
                        <button type="button" disabled={!enemyTeam.length} onClick={() => onClearTeam("enemy")}>Limpar</button>
                    </div>
                    </section>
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