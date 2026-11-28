"use client";

import { useState } from "react";
import { PartySlotsPreview, type SelectablePokemon } from "./PartySlotsPreview";
import { PokemonActionModal, type PokemonMoveOption } from "./PokemonActionModal";

interface TeamBuilderPanelProps {
    pool: SelectablePokemon[];
    playerTeam: SelectablePokemon[];
    enemyTeam: SelectablePokemon[];
    playerMovesBySlot?: PokemonMoveOption[][];
    enemyMovesBySlot?: PokemonMoveOption[][];
    maxSlots?: number;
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
    maxSlots = 6,
    startingBattle,
    onAddPokemon,
    onRemovePokemon,
    onUpdateMoves,
    onRandomizeOne,
    onClearTeam,
    onStartBattle,
}: TeamBuilderPanelProps) {
    const [targetSide, setTargetSide] = useState<"player" | "enemy">("player");
    const [search, setSearch] = useState("");
    const [inspectedPokemon, setInspectedPokemon] = useState<SelectablePokemon | null>(null);

    const activeTeam = targetSide === "player" ? playerTeam : enemyTeam;
    const isTeamFull = activeTeam.length >= maxSlots;
    const canStart = playerTeam.length > 0 && enemyTeam.length > 0 && !startingBattle;

    const filteredPool = pool.filter((p) =>
        p.name.toLowerCase().includes(search.trim().toLowerCase())
    );

    return (
        <div className="mx-auto w-full max-w-350 space-y-4 px-2 py-2 text-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-900/90 p-4">
                <div>
                    <h2 className="text-base font-bold text-white sm:text-lg">
                        Preparação da Batalha
                    </h2>
                    <p className="text-xs text-slate-400">
                        Escolha os Pokémon do seu time e do adversário ou use o sorteio aleatório.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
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

                    <button
                        type="button"
                        disabled={isTeamFull || pool.length === 0}
                        onClick={() => onRandomizeOne(targetSide)}
                        className="rounded-md border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        Sortear Aleatório
                    </button>

                    <button
                        type="button"
                        disabled={activeTeam.length === 0}
                        onClick={() => onClearTeam(targetSide)}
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
                        {startingBattle ? "Carregando..." : "Iniciar Batalha"}
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <PartySlotsPreview
                    title="Seu Time"
                    accentClass="text-sky-300"
                    side="player"
                    selectedTeam={playerTeam}
                    teamMoves={playerMovesBySlot}
                    maxSlots={maxSlots}
                    onRemoveAt={(idx) => onRemovePokemon("player", idx)}
                    onUpdateMovesAt={(idx, moves) => onUpdateMoves?.("player", idx, moves)}
                />
                <PartySlotsPreview
                    title="Time Adversário"
                    accentClass="text-rose-300"
                    side="enemy"
                    selectedTeam={enemyTeam}
                    teamMoves={enemyMovesBySlot}
                    maxSlots={maxSlots}
                    onRemoveAt={(idx) => onRemovePokemon("enemy", idx)}
                    onUpdateMovesAt={(idx, moves) => onUpdateMoves?.("enemy", idx, moves)}
                />
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                        Adicionando para:{" "}
                        <strong className={targetSide === "player" ? "text-sky-300" : "text-rose-300"}>
                            {targetSide === "player" ? "Seu Time" : "Adversário"}
                        </strong>
                    </span>

                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar Pokémon..."
                        className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none sm:w-60"
                    />
                </div>

                <div className="grid max-h-95 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-4 md:grid-cols-6">
                    {filteredPool.map((poke, idx) => {
                        const spriteUrl = getPokeSprite(poke);

                        return (
                            <button
                                key={`${poke.id ?? poke.name}-${idx}`}
                                type="button"
                                disabled={isTeamFull}
                                onClick={() => setInspectedPokemon(poke)}
                                className="flex flex-col items-center rounded border border-slate-800 bg-slate-800/60 p-2.5 text-center transition hover:border-sky-400/70 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                {spriteUrl && (
                                    <img
                                        src={spriteUrl}
                                        alt={poke.name}
                                        className="h-36 w-36 object-contain"
                                    />
                                )}
                                <span className="mt-1.5 w-full truncate text-lg capitalize text-white">
                                    {poke.name}
                                </span>
                            </button>
                        );
                    })}
                </div>

                <PokemonActionModal
                    pokemon={inspectedPokemon}
                    targetSide={targetSide}
                    isTeamFull={isTeamFull}
                    onClose={() => setInspectedPokemon(null)}
                    onConfirmAdd={(poke, chosenMoves) => onAddPokemon(targetSide, poke, chosenMoves)}
                />
            </div>
        </div>
    );
}