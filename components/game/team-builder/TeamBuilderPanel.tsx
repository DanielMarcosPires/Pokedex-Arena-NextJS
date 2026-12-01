"use client";

import { useMemo, useState } from "react";
import { PartySlotsPreview, type SelectablePokemon } from "./PartySlotsPreview";
import { PokemonActionModal, type PokemonMoveOption } from "./PokemonActionModal";

interface TeamBuilderPanelProps {
    pool: SelectablePokemon[];
    playerTeam: SelectablePokemon[];
    enemyTeam: SelectablePokemon[];
    playerMovesBySlot?: PokemonMoveOption[][];
    enemyMovesBySlot?: PokemonMoveOption[][];
    generation?: number;
    minimumTeamSize?: number;
    maxSlots?: number;
    onlineMode?: boolean;
    onlineReady?: boolean;
    startingBattle: boolean;
    onAddPokemon: (
        target: "player" | "enemy",
        pokemon: SelectablePokemon,
        selectedMoves?: PokemonMoveOption[]
    ) => void;
    onRemovePokemon: (target: "player" | "enemy", index: number) => void;
    onUpdateMoves?: (
        target: "player" | "enemy",
        index: number,
        moves: PokemonMoveOption[]
    ) => void;
    onRandomizeOne: (target: "player" | "enemy") => void;
    onClearTeam: (target: "player" | "enemy") => void;
    onStartBattle: () => void;
}

function getPokeSprite(poke: SelectablePokemon): string | undefined {
    const anyPoke = poke as unknown as {
        getSprites?: () => { front_default?: string } | undefined;
        sprites?: { front_default?: string };
    };
    return anyPoke.getSprites?.()?.front_default ?? anyPoke.sprites?.front_default;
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
    const [pickerSide, setPickerSide] = useState<"player" | "enemy" | null>(null);
    const [pickerSearch, setPickerSearch] = useState("");
    const [inspectedPokemon, setInspectedPokemon] = useState<SelectablePokemon | null>(null);

    const activeSideForModal = onlineMode ? "player" : pickerSide ?? targetSide;
    const activeTeam = activeSideForModal === "player" ? playerTeam : enemyTeam;
    const isTeamFull = activeTeam.length >= maxSlots;
    const canStart =
        playerTeam.length >= minimumTeamSize &&
        (onlineMode || enemyTeam.length >= minimumTeamSize) &&
        !startingBattle;

    const filteredPool = useMemo(() => {
        const q = pickerSearch.trim().toLowerCase();
        if (!q) return pool;
        return pool.filter((p) => p.name.toLowerCase().includes(q));
    }, [pool, pickerSearch]);

    function openSlotPicker(side: "player" | "enemy") {
        const sideTeam = side === "player" ? playerTeam : enemyTeam;
        if (sideTeam.length >= maxSlots || pool.length === 0) return;
        setTargetSide(side);
        setPickerSide(side);
        setPickerSearch("");
    }

    function closeAllModals() {
        setPickerSide(null);
        setPickerSearch("");
        setInspectedPokemon(null);
    }

    return (
        <div className="mx-auto w-full max-w-350 space-y-4 px-2 py-2 text-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-900/90 p-4">
                <div>
                    <h2 className="text-base font-bold text-white sm:text-lg">
                        Preparação da Batalha
                    </h2>
                    <p className="text-xs text-slate-400">
                        Clique em um slot vazio para escolher um Pokémon e configurar seus golpes.
                    </p>
                    {minimumTeamSize > 1 && (
                        <p className="mt-1 text-xs text-amber-300">
                            O formato de dupla exige pelo menos {minimumTeamSize} Pokémon por equipe.
                        </p>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {!onlineMode && (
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
                    )}

                    <button
                        type="button"
                        disabled={isTeamFull || pool.length === 0}
                        onClick={() => onRandomizeOne(onlineMode ? "player" : targetSide)}
                        className="rounded-md border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        Sortear Aleatório
                    </button>

                    <button
                        type="button"
                        disabled={activeTeam.length === 0}
                        onClick={() => onClearTeam(onlineMode ? "player" : targetSide)}
                        className="rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        Limpar
                    </button>

                    <button
                        type="button"
                        disabled={!canStart}
                        onClick={onStartBattle}
                        className="rounded-md bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        {startingBattle
                            ? "Carregando..."
                            : onlineMode
                              ? onlineReady
                                  ? "Desfazer confirmação"
                                  : "Confirmar time"
                              : "Iniciar Batalha"}
                    </button>
                </div>
            </div>

            <div className={`grid grid-cols-1 gap-3 ${onlineMode ? "" : "lg:grid-cols-2"}`}>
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
                    onUpdateMovesAt={(idx, moves) => onUpdateMoves?.("player", idx, moves)}
                />
                {!onlineMode && (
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
                        onUpdateMovesAt={(idx, moves) => onUpdateMoves?.("enemy", idx, moves)}
                    />
                )}
            </div>

            {pickerSide && !inspectedPokemon && (
                <div
                    className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 p-4"
                    role="presentation"
                >
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-label="Escolher Pokémon para o slot"
                        className="flex max-h-[85vh] w-full max-w-4xl flex-col rounded-2xl border border-slate-700/80 bg-slate-900 p-5 text-slate-100 shadow-2xl"
                    >
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                            <div>
                                <span
                                    className={`inline-block rounded px-2.5 py-0.5 text-xs font-bold uppercase ${
                                        pickerSide === "player"
                                            ? "bg-sky-500/20 text-sky-300"
                                            : "bg-rose-500/20 text-rose-300"
                                    }`}
                                >
                                    {pickerSide === "player" ? "Seu Time" : "Adversário"}
                                </span>
                                <h3 className="mt-1 text-lg font-bold text-white">
                                    Selecione um Pokémon
                                </h3>
                            </div>

                            <button
                                type="button"
                                onClick={closeAllModals}
                                className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-sm font-semibold text-slate-300 transition hover:bg-slate-700"
                            >
                                Fechar
                            </button>
                        </div>

                        <input
                            type="text"
                            value={pickerSearch}
                            onChange={(e) => setPickerSearch(e.target.value)}
                            placeholder="Buscar Pokémon pelo nome..."
                            autoFocus
                            className="mb-4 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-400 outline-none focus:border-sky-400"
                        />

                        <div className="grid grid-cols-2 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4">
                            {filteredPool.map((poke, idx) => {
                                const spriteUrl = getPokeSprite(poke);
                                return (
                                    <button
                                        key={`${poke.id ?? poke.name}-${idx}`}
                                        type="button"
                                        onClick={() => setInspectedPokemon(poke)}
                                        className="flex flex-col items-center rounded-xl border border-slate-800 bg-slate-800/60 p-3 text-center transition hover:border-sky-400/70 hover:bg-slate-800"
                                    >
                                        {spriteUrl && (
                                            <img
                                                src={spriteUrl}
                                                alt={poke.name}
                                                className="h-24 w-24 object-contain"
                                            />
                                        )}
                                        <span className="mt-2 w-full truncate text-sm font-semibold capitalize text-white">
                                            {poke.name}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}

            <PokemonActionModal
                pokemon={inspectedPokemon}
                targetSide={activeSideForModal}
                generation={generation}
                isTeamFull={isTeamFull}
                onClose={closeAllModals}
                onConfirmAdd={(poke, chosenMoves) => {
                    onAddPokemon(activeSideForModal, poke, chosenMoves);
                    closeAllModals();
                }}
            />
        </div>
    );
}