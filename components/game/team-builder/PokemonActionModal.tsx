"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { getMoveTypeTheme } from "@/game/battle/Moves/MoveStyles";
import {
    filterLearnableMovesForGeneration,
    toMoveId,
} from "@/game/battle/pokemonShowdownSimulator";
import type { SelectablePokemon } from "./PartySlotsPreview";
import { enrichMovesWithApiDetails } from "./typescript/moveDetailsLoader";
import { PokemonStatsChart } from "./PokemonStatsChart";
import { MoveBadges, MoveCard } from "./MoveCard";
import {
    buildGroups,
    extractAvailableMoves,
    extractSummary,
    formatMeta,
    getMoveTheme,
    GROUP_OPTIONS,
    MAX_MOVES,
    type GroupByMode,
    type PokemonMoveOption,
} from "./typescript/pokemonModalHelpers";
import type { PokemonStats } from "@/game/pokemon/Pokemon";
import {
    filterMovesByTerrain,
    TERRAIN_FILTER_OPTIONS,
    type TerrainFilter,
} from "@/game/battle/simulator/moveTerrain";
import {
    buildMoveLearningIndex,
    filterMoveCatalog,
    getMoveLearningSources,
    LEARNING_METHOD_OPTIONS,
    type LearningMethod,
    type LearningMethodFilter,
    type MoveLearningSource,
} from "@/game/pokemon/moveLearningMethods";

export type { PokemonMoveOption } from "./typescript/pokemonModalHelpers";
export { extractAvailableMoves } from "./typescript/pokemonModalHelpers";

interface PokemonActionModalProps {
    pokemon: SelectablePokemon;
    targetSide: "player" | "enemy";
    isTeamFull: boolean;
    slotIndex: number;
    initialMoveIds: string[];
    generation: number;
    onClose: () => void;
    onConfirmAdd: (pokemon: SelectablePokemon, selectedMoves: PokemonMoveOption[]) => void;
    onConfirmUpdateSlot: (
        targetSide: "player" | "enemy",
        slotIndex: number,
        selectedMoves: PokemonMoveOption[]
    ) => void;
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

const EMPTY_MOVE_SLOT: PokemonMoveOption = {
    id: "",
    name: "",
    type: "normal",
    category: "status",
    power: 0,
    accuracy: 0,
    priority: 0,
    description: "",
    terrainEffect: "",
    target: "",
    selfBoost: {
        stat: "attack",
        stages: 0,
    },
    selfBoosts: [],
    targetDebuff: {
        stat: "attack",
        stages: 0,
        chance: 0,
    },
    targetDebuffs: [],
    statusEffect: {
        status: "poison",
        chance: 0,
        target: "enemy",
    },
    healRatio: 0,
    drainRatio: 0,
    recoilRatio: 0,
    minHits: 0,
    maxHits: 0,
    criticalStage: 0,
};

function normalizeMoveIds(rawInput: unknown): string[] {
    if (!Array.isArray(rawInput)) {
        return [];
    }
    return rawInput.filter((item): item is string => typeof item === "string");
}

function normalizePokemon(rawInput: unknown): {
    pokemon: SelectablePokemon;
    hasPokemon: boolean;
} {
    if (typeof rawInput !== "object" || rawInput === null) {
        return { pokemon: EMPTY_POKEMON, hasPokemon: false };
    }
    const record = rawInput as Record<string, unknown>;
    const rawName = typeof record.name === "string" ? record.name.trim() : "";
    if (rawName.length === 0) {
        return { pokemon: EMPTY_POKEMON, hasPokemon: false };
    }
    return {
        pokemon: rawInput as SelectablePokemon,
        hasPokemon: true,
    };
}

function getPokemonSprite(pokemon: SelectablePokemon): string {
    const raw = pokemon as unknown as Record<string, unknown>;
    const spritesObj =
        typeof raw.sprites === "object" && raw.sprites !== null
            ? (raw.sprites as Record<string, unknown>)
            : {};
    const directFront =
        typeof spritesObj.front_default === "string" ? spritesObj.front_default : "";
    if (directFront.trim().length > 0) return directFront;

    const getSpritesFn =
        typeof raw.getSprites === "function" ? raw.getSprites : null;
    if (!getSpritesFn) return "";

    try {
        const fnResult = (getSpritesFn as () => unknown)();
        if (typeof fnResult !== "object" || fnResult === null) return "";
        const fnFront = (fnResult as Record<string, unknown>).front_default;
        return typeof fnFront === "string" ? fnFront : "";
    } catch {
        return "";
    }
}

function toCanonicalMoveKey(value: string): string {
    return toMoveId(value).replace(/\d+$/, "");
}

function deduplicateMoveOptions(moves: PokemonMoveOption[]): PokemonMoveOption[] {
    const seen = new Set<string>();
    const unique: PokemonMoveOption[] = [];

    for (const move of moves) {
        const baseId = move.id.trim();
        const key = toCanonicalMoveKey(baseId.length > 0 ? baseId : move.name);
        if (key.length === 0 || seen.has(key)) continue;
        seen.add(key);
        unique.push({
            ...move,
            id: baseId.length > 0 ? baseId : key,
        });
    }

    return unique;
}

function buildEmptySlots(): string[] {
    return Array.from({ length: MAX_MOVES }, () => "");
}

function fillSlotsFromIds(ids: string[]): string[] {
    const next = buildEmptySlots();
    const seen = new Set<string>();
    let slotIdx = 0;

    for (const rawId of ids) {
        if (slotIdx >= MAX_MOVES) break;
        const key = toCanonicalMoveKey(rawId);
        if (key.length === 0 || seen.has(key)) continue;
        seen.add(key);
        next[slotIdx] = rawId;
        slotIdx += 1;
    }

    return next;
}

function PokemonSummarySection({
    pokemon,
    spriteUrl,
    types,
    stats,
}: {
    pokemon: SelectablePokemon;
    spriteUrl: string;
    types: string[];
    stats: ReturnType<typeof extractSummary>["stats"];
}) {
    return (
        <section
            aria-label={`Resumo de ${pokemon.name}`}
            className="mt-4 grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12"
        >
            <div className="flex h-full flex-col items-center justify-center gap-4 rounded-xl border border-slate-800 bg-slate-950/75 p-4 sm:flex-row lg:col-span-5">
                {spriteUrl.trim().length > 0 ? (
                    <img
                        src={spriteUrl}
                        alt={pokemon.name}
                        className="h-32 w-32 shrink-0 object-contain drop-shadow-[0_8px_16px_rgba(0,0,0,0.6)]"
                    />
                ) : (
                    <></>
                )}

                <div className="min-w-0 flex-1 text-center sm:text-left">
                    <h2 className="truncate text-2xl font-bold capitalize text-white">
                        {pokemon.name}
                    </h2>

                    {types.length > 0 ? (
                        <ul
                            aria-label="Tipos do Pokémon"
                            className="mt-2.5 flex flex-wrap items-center justify-center gap-2 sm:justify-start"
                        >
                            {types.map((pokeType) => {
                                const theme = getMoveTypeTheme(pokeType.toLowerCase());
                                return (
                                    <li key={pokeType}>
                                        <span
                                            className={`inline-flex items-center rounded-md border px-3 py-1 text-xs font-bold uppercase tracking-wider shadow-sm ${theme.badge}`}
                                        >
                                            {pokeType}
                                        </span>
                                    </li>
                                );
                            })}
                        </ul>
                    ) : (
                        <></>
                    )}
                </div>
            </div>

            <div className="flex h-full flex-col justify-center lg:col-span-7 [&>div]:h-full">
                <PokemonStatsChart types={types} stats={stats} maxStatScale={0} />
            </div>
        </section>
    );
}

function ActiveMoveSlotsGrid({
    slots,
    onRemoveMove,
}: {
    slots: PokemonMoveOption[];
    onRemoveMove: (id: string) => void;
}) {
    return (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {slots.map((move, idx) => {
                if (move.id.trim().length === 0) {
                    return (
                        <div
                            key={`slot-${idx}`}
                            className="flex min-h-19.5 items-center justify-between rounded-lg border border-dashed border-slate-800 bg-slate-900/50 px-3.5 py-2.5 text-sm text-slate-500"
                        >
                            <span className="font-medium">Slot {idx + 1}</span>
                            <span className="text-sm">Sem golpe</span>
                        </div>
                    );
                }

                const theme = getMoveTheme(move);
                return (
                    <button
                        key={`active-${move.id}-${idx}`}
                        type="button"
                        onClick={() => onRemoveMove(move.id)}
                        title="Clique para remover este golpe"
                        className={`flex min-h-19.5 cursor-pointer flex-col justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left transition-colors hover:opacity-85 ${theme.border} ${theme.cardSelectedBg}`}
                    >
                        <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-lg font-bold capitalize text-white">
                                {move.name}
                            </span>
                            <MoveBadges move={move} />
                        </div>
                        <div className="flex items-center justify-between gap-2 text-sm text-slate-300">
                            <span>{formatMeta(move)}</span>
                            <span className="ml-auto font-semibold text-rose-200">
                                Remover
                            </span>
                        </div>
                    </button>
                );
            })}
        </div>
    );
}

function ActiveMoveSetSection({
    chosenCount,
    slots,
    hasMoves,
    onRandomize,
    onRemoveMove,
}: {
    chosenCount: number;
    slots: PokemonMoveOption[];
    hasMoves: boolean;
    onRandomize: () => void;
    onRemoveMove: (id: string) => void;
}) {
    return (
        <section
            aria-label="Golpes selecionados"
            className="mt-5 border-t border-slate-800 pt-4"
        >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h3 className="text-base font-bold text-white">
                        Golpes Selecionados ({chosenCount}/{MAX_MOVES})
                    </h3>
                    <p className="text-sm text-slate-400">
                        Clique em um golpe abaixo para escolher em qual slot colocá-lo.
                    </p>
                </div>

                <button
                    type="button"
                    disabled={!hasMoves}
                    onClick={onRandomize}
                    className="cursor-pointer rounded-lg border border-amber-400/50 bg-amber-500/15 px-3.5 py-2 text-lg font-semibold text-amber-200 transition-colors hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                >
                    Embaralhar Golpes
                </button>
            </div>

            <div className="mb-4 rounded-xl border border-sky-500/30 bg-slate-950/75 p-3.5">
                <h4 className="mb-2.5 text-sm font-bold uppercase tracking-wider text-sky-300">
                    Golpes Ativos no Set
                </h4>

                <ActiveMoveSlotsGrid slots={slots} onRemoveMove={onRemoveMove} />
            </div>
        </section>
    );
}

function SlotPickerModal({
    pendingMove,
    slots,
    onSelectSlot,
    onClose,
}: {
    pendingMove: PokemonMoveOption;
    slots: PokemonMoveOption[];
    onSelectSlot: (slotIndex: number) => void;
    onClose: () => void;
}) {
    if (pendingMove.id.trim().length === 0) return <></>;

    const pendingTheme = getMoveTheme(pendingMove);

    return (
        <div
            className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/80 p-4"
            role="presentation"
            onClick={onClose}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label={`Escolher slot para ${pendingMove.name}`}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-3xl rounded-2xl border border-slate-700/80 bg-slate-900 p-5 text-sm text-slate-100 shadow-2xl"
            >
                <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
                    <div>
                        <span className="inline-block rounded bg-sky-500/20 px-2.5 py-0.5 text-xs font-bold uppercase text-sky-300">
                            Escolher Posição no Set
                        </span>
                        <h3 className="mt-1 text-lg font-bold text-white">
                            Onde deseja colocar{" "}
                            <span className="capitalize text-sky-300">{pendingMove.name}</span>?
                        </h3>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-sm font-semibold text-slate-200 transition-colors hover:bg-slate-700"
                    >
                        Cancelar
                    </button>
                </div>

                <div
                    className={`mt-4 flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${pendingTheme.border} ${pendingTheme.cardSelectedBg}`}
                >
                    <div className="min-w-0">
                        <span className="block truncate text-base font-bold capitalize text-white">
                            {pendingMove.name}
                        </span>
                        <span className="text-xs text-slate-300">
                            {formatMeta(pendingMove)}
                        </span>
                    </div>
                    <MoveBadges move={pendingMove} />
                </div>

                <div className="mt-4 rounded-xl border border-sky-500/30 bg-slate-950/75 p-3.5">
                    <h4 className="mb-2.5 text-sm font-bold uppercase tracking-wider text-sky-300">
                        Golpes Ativos no Set — Selecione o Slot
                    </h4>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {slots.map((move, idx) => {
                            if (move.id.trim().length === 0) {
                                return (
                                    <button
                                        key={`pick-slot-${idx}`}
                                        type="button"
                                        onClick={() => onSelectSlot(idx)}
                                        className="flex min-h-19.5 cursor-pointer items-center justify-between rounded-lg border border-dashed border-slate-700 bg-slate-900/60 px-3.5 py-2.5 text-sm text-slate-400 transition-colors hover:border-sky-400 hover:bg-sky-500/10 hover:text-white"
                                    >
                                        <span className="font-bold">Slot {idx + 1}</span>
                                        <span className="font-semibold text-sky-300">
                                            + Colocar aqui
                                        </span>
                                    </button>
                                );
                            }

                            const theme = getMoveTheme(move);
                            return (
                                <button
                                    key={`pick-slot-${move.id}-${idx}`}
                                    type="button"
                                    onClick={() => onSelectSlot(idx)}
                                    title={`Substituir ${move.name} no Slot ${idx + 1}`}
                                    className={`flex min-h-19.5 cursor-pointer flex-col justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left transition-all hover:ring-2 hover:ring-sky-400 ${theme.border} ${theme.cardSelectedBg}`}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="truncate text-lg font-bold capitalize text-white">
                                            {move.name}
                                        </span>
                                        <MoveBadges move={move} />
                                    </div>
                                    <div className="flex items-center justify-between gap-2 text-sm text-slate-300">
                                        <span>Slot {idx + 1} · {formatMeta(move)}</span>
                                        <span className="ml-auto font-semibold text-amber-200">
                                            Substituir
                                        </span>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
}

function MoveCatalogSection({
    hasAnyMoves,
    groupedMoves,
    groupBy,
    search,
    learningFilter,
    terrainFilter,
    learningIndex,
    learningCounts,
    totalMoves,
    generation,
    selectedSet,
    onSelectGroup,
    onSelectLearningFilter,
    onSelectTerrainFilter,
    onSearchChange,
    onToggleMove,
}: {
    hasAnyMoves: boolean;
    groupedMoves: ReturnType<typeof buildGroups>;
    groupBy: GroupByMode;
    search: string;
    learningFilter: LearningMethodFilter;
    terrainFilter: TerrainFilter;
    learningIndex: ReadonlyMap<string, readonly MoveLearningSource[]>;
    learningCounts: ReadonlyMap<LearningMethod, number>;
    totalMoves: number;
    generation: number;
    selectedSet: Set<string>;
    onSelectGroup: (mode: GroupByMode) => void;
    onSelectLearningFilter: (method: LearningMethodFilter) => void;
    onSelectTerrainFilter: (filter: TerrainFilter) => void;
    onSearchChange: (value: string) => void;
    onToggleMove: (id: string) => void;
}) {
    if (!hasAnyMoves) {
        return (
            <p className="rounded-lg border border-slate-800 bg-slate-950/50 p-3.5 text-sm text-slate-400">
                Nenhum golpe disponível nesta geração.
            </p>
        );
    }

    return (
        <section aria-label="Lista de golpes disponíveis">
            <div className="mb-4 space-y-3 rounded-xl border border-slate-800 bg-slate-950/50 p-3.5">
                <div className="grid gap-3 sm:grid-cols-3">
                    <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold text-slate-300">
                        Método de aprendizado
                        <select
                            value={learningFilter}
                            onChange={(event) => onSelectLearningFilter(event.target.value as LearningMethodFilter)}
                            className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm font-normal text-white outline-none focus:border-sky-400"
                        >
                            <option value="all">Todos ({totalMoves})</option>
                            {LEARNING_METHOD_OPTIONS.map(({ id, label }) => {
                                const count = learningCounts.get(id) ?? 0;
                                if (count === 0 && learningFilter !== id) return null;
                                return (
                                    <option key={id} value={id}>
                                        {label} ({count})
                                    </option>
                                );
                            })}
                        </select>
                    </label>
                    <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold text-slate-300">
                        Pesquisar golpe
                        <input
                            type="search"
                            value={search}
                            onChange={(event) => onSearchChange(event.target.value)}
                            placeholder="Nome do golpe..."
                            className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm font-normal text-white placeholder-slate-400 outline-none focus:border-sky-400"
                        />
                    </label>
                    <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold text-slate-300">
                        Efeito no terreno
                        <select
                            value={terrainFilter}
                            onChange={(event) => onSelectTerrainFilter(event.target.value as TerrainFilter)}
                            className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm font-normal text-white outline-none focus:border-sky-400"
                        >
                            {TERRAIN_FILTER_OPTIONS.map(({ id, label }) => (
                                <option key={id} value={id}>{label}</option>
                            ))}
                        </select>
                    </label>
                </div>
                <p className="text-xs text-slate-400">
                    Métodos registrados até a geração {generation}. Um golpe pode ter vários métodos.
                    A marca G seguida de um número indica o último registro em uma geração anterior.
                </p>
                <p className="text-sm font-semibold text-slate-300">Agrupar por</p>
                <nav aria-label="Agrupar golpes por" className="flex flex-wrap gap-2">
                    {GROUP_OPTIONS.map((opt) => (
                        <button
                            key={opt.id}
                            type="button"
                            onClick={() => onSelectGroup(opt.id)}
                            aria-pressed={groupBy === opt.id}
                            className={`rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors ${
                                groupBy === opt.id
                                    ? "border-sky-400 bg-sky-500/20 text-sky-200"
                                    : "border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-500"
                            }`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </nav>
            </div>

            {groupedMoves.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/50 p-3.5 text-sm text-slate-400">
                    <span>Nenhum golpe encontrado com os filtros atuais.</span>
                    <button
                        type="button"
                        onClick={() => {
                            onSearchChange("");
                            onSelectLearningFilter("all");
                            onSelectTerrainFilter("all");
                        }}
                        className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm font-semibold text-slate-300 hover:bg-slate-700"
                    >
                        Limpar filtros
                    </button>
                </div>
            ) : (
                <div className="space-y-5">
                    {groupedMoves.map((group) => (
                        <div key={group.key} className="space-y-2.5">
                            <div className="flex items-center justify-between border-b border-slate-800/90 pb-1.5">
                                <h4 className="text-sm font-bold uppercase tracking-wider text-sky-300">
                                    {group.title}
                                </h4>
                                <span className="text-xs text-slate-400">
                                    {group.items.length}{" "}
                                    {group.items.length === 1 ? "golpe" : "golpes"}
                                </span>
                            </div>

                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                {group.items.map((move) => {
                                    const checked = selectedSet.has(move.id);
                                    return (
                                        <MoveCard
                                            key={move.id}
                                            move={move}
                                            learningSources={getMoveLearningSources(learningIndex, move.name)}
                                            generation={generation}
                                            isChecked={checked}
                                            disabled={false}
                                            onToggle={onToggleMove}
                                        />
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </section>
    );
}

export function PokemonActionModal(props: PokemonActionModalProps) {
    const { pokemon, hasPokemon } = normalizePokemon(props.pokemon);
    if (!hasPokemon) return null;
    const key = [props.targetSide, props.slotIndex, pokemon.id, props.generation].join("-");
    return <PokemonMoveEditor key={key} {...props} />;
}

function PokemonMoveEditor({
    pokemon,
    targetSide,
    isTeamFull,
    slotIndex,
    initialMoveIds,
    generation = 9,
    onClose,
    onConfirmAdd,
    onConfirmUpdateSlot,
}: PokemonActionModalProps) {
    const [movesList, setMovesList] = useState<PokemonMoveOption[]>([]);
    const [slotIds, setSlotIds] = useState<string[]>(buildEmptySlots);
    const [search, setSearch] = useState("");
    const [groupBy, setGroupBy] = useState<GroupByMode>("elementType");
    const [learningFilter, setLearningFilter] = useState<LearningMethodFilter>("all");
    const [terrainFilter, setTerrainFilter] = useState<TerrainFilter>("all");
    const [pendingMove, setPendingMove] = useState<PokemonMoveOption>(EMPTY_MOVE_SLOT);
    const [movesError, setMovesError] = useState("");
    const [movesLoading, setMovesLoading] = useState(true);

    const safeInitialMoveIds = useMemo(
        () => normalizeMoveIds(initialMoveIds),
        [initialMoveIds]
    );

    const safePokemon = pokemon;
    const summary = useMemo(() => extractSummary(safePokemon), [safePokemon]);

    useEffect(() => {
        let cancelled = false;
        const base = extractAvailableMoves(safePokemon);

        void (async () => {
            try {
                const learnable = await filterLearnableMovesForGeneration(
                    generation,
                    safePokemon.name,
                    base
                );
                if (cancelled) return;

                const availableMoves = deduplicateMoveOptions(learnable as PokemonMoveOption[]);
                setMovesLoading(false);
                const seedIds =
                    safeInitialMoveIds.length > 0
                        ? safeInitialMoveIds.slice(0, MAX_MOVES)
                        : availableMoves.slice(0, MAX_MOVES).map((move) => move.id);
                setMovesList(availableMoves);
                setSlotIds(fillSlotsFromIds(seedIds));

                const enriched = await enrichMovesWithApiDetails(availableMoves);
                if (cancelled || !Array.isArray(enriched)) return;
                const uniqueEnriched = deduplicateMoveOptions(enriched);
                setMovesList(uniqueEnriched);
                const validIds = new Set(uniqueEnriched.map((move) => move.id));
                setSlotIds((previous) => {
                    const seen = new Set<string>();
                    return previous.map((id) => {
                        if (id.trim().length === 0 || !validIds.has(id)) return "";
                        const key = toCanonicalMoveKey(id);
                        if (key.length === 0 || seen.has(key)) return "";
                        seen.add(key);
                        return id;
                    });
                });
            } catch (error) {
                if (cancelled) return;
                console.error(
                    "Não foi possível carregar golpes legais para a geração.",
                    error
                );
                setMovesLoading(false);
                setMovesError("Não foi possível carregar os golpes desta geração.");
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [safePokemon, safeInitialMoveIds, generation]);

    const movesById = useMemo(() => {
        const map = new Map<string, PokemonMoveOption>();
        movesList.forEach((m) => {
            map.set(m.id, m);
            const key = toCanonicalMoveKey(m.id.trim().length > 0 ? m.id : m.name);
            if (key.length > 0 && !map.has(key)) {
                map.set(key, m);
            }
        });
        return map;
    }, [movesList]);

    const learningIndex = useMemo(
        () => buildMoveLearningIndex(safePokemon.moves ?? [], generation),
        [safePokemon, generation]
    );

    const learningCounts = useMemo(() => {
        const counts = new Map<LearningMethod, number>();
        for (const move of movesList) {
            for (const source of getMoveLearningSources(learningIndex, move.name)) {
                counts.set(source.method, (counts.get(source.method) ?? 0) + 1);
            }
        }
        return counts;
    }, [movesList, learningIndex]);

    const grouped = useMemo(
        () => buildGroups(
            filterMovesByTerrain(
                filterMoveCatalog(movesList, learningIndex, learningFilter, search),
                generation,
                terrainFilter
            ),
            groupBy
        ),
        [movesList, learningIndex, learningFilter, search, generation, terrainFilter, groupBy]
    );

    const selectedSet = useMemo(() => {
        const set = new Set<string>();
        slotIds.forEach((id) => {
            if (id.trim().length === 0) return;
            set.add(id);
            const key = toCanonicalMoveKey(id);
            if (key.length > 0) set.add(key);
        });
        return set;
    }, [slotIds]);

    const slots = useMemo(
        () =>
            slotIds.map((id) => {
                if (id.trim().length === 0) return EMPTY_MOVE_SLOT;
                const byId = movesById.get(id);
                if (byId) return byId;
                const byKey = movesById.get(toCanonicalMoveKey(id));
                return byKey ? byKey : EMPTY_MOVE_SLOT;
            }),
        [slotIds, movesById]
    );

    const chosenMoves = useMemo(() => {
        const seen = new Set<string>();
        const unique: PokemonMoveOption[] = [];
        for (const move of slots) {
            if (move.id.trim().length === 0) continue;
            const key = toCanonicalMoveKey(move.id.trim().length > 0 ? move.id : move.name);
            if (key.length === 0 || seen.has(key)) continue;
            seen.add(key);
            unique.push(move);
        }
        return unique;
    }, [slots]);

    const handleMoveCardClick = useCallback(
        (id: string) => {
            const targetKey = toCanonicalMoveKey(id);
            const isAlreadySelected =
                selectedSet.has(id) || (targetKey.length > 0 && selectedSet.has(targetKey));
            if (isAlreadySelected) {
                setSlotIds((prev) =>
                    prev.map((slotId) => {
                        if (slotId.trim().length === 0) return "";
                        if (slotId === id) return "";
                        if (targetKey.length > 0 && toCanonicalMoveKey(slotId) === targetKey) {
                            return "";
                        }
                        return slotId;
                    })
                );
                return;
            }
            const byId = movesById.get(id);
            const byKey = targetKey.length > 0 ? movesById.get(targetKey) : undefined;
            const found = byId ? byId : byKey ? byKey : EMPTY_MOVE_SLOT;
            if (found.id.trim().length > 0) {
                setPendingMove(found);
            }
        },
        [selectedSet, movesById]
    );

    const handleRemoveMove = useCallback((id: string) => {
        const targetKey = toCanonicalMoveKey(id);
        setSlotIds((prev) =>
            prev.map((slotId) => {
                if (slotId.trim().length === 0) return "";
                if (slotId === id) return "";
                if (targetKey.length > 0 && toCanonicalMoveKey(slotId) === targetKey) {
                    return "";
                }
                return slotId;
            })
        );
    }, []);

    const handleAssignToSlot = useCallback(
        (targetSlotIdx: number) => {
            if (pendingMove.id.trim().length === 0) return;
            const pendingKey = toCanonicalMoveKey(
                pendingMove.id.trim().length > 0 ? pendingMove.id : pendingMove.name
            );
            setSlotIds((prev) => {
                const next = prev.map((slotId) => {
                    if (slotId.trim().length === 0) return "";
                    if (slotId === pendingMove.id) return "";
                    if (
                        pendingKey.length > 0 &&
                        toCanonicalMoveKey(slotId) === pendingKey
                    ) {
                        return "";
                    }
                    return slotId;
                });
                next[targetSlotIdx] = pendingMove.id;
                return next;
            });
            setPendingMove(EMPTY_MOVE_SLOT);
        },
        [pendingMove]
    );


    const spriteUrl = getPokemonSprite(safePokemon);
    const isEditingSlot = slotIndex >= 0;

    function handlePrimary() {
        if (isEditingSlot) {
            onConfirmUpdateSlot(targetSide, slotIndex, chosenMoves);
            onClose();
            return;
        }
        if (isTeamFull) return;
        onConfirmAdd(safePokemon, chosenMoves);
        onClose();
    }

    function handleRandomize() {
        if (movesList.length === 0) {
            setSlotIds(buildEmptySlots());
            return;
        }
        const pool = deduplicateMoveOptions(movesList);
        for (let i = pool.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const temp = pool[i];
            pool[i] = pool[j];
            pool[j] = temp;
        }
        setSlotIds(fillSlotsFromIds(pool.slice(0, MAX_MOVES).map((m) => m.id)));
    }

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4"
            role="presentation"
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label={`Opções de ${safePokemon.name}`}
                className="relative max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-2xl border border-slate-700/80 bg-slate-900 p-5 text-sm text-slate-100 shadow-2xl"
            >
                <header className="flex items-center justify-between gap-4 border-b border-slate-800 pb-4">
                    <span
                        className={`inline-block rounded px-3 py-1 text-xs font-bold uppercase ${
                            targetSide === "player"
                                ? "bg-sky-500/20 text-sky-300"
                                : "bg-rose-500/20 text-rose-300"
                        }`}
                    >
                        {targetSide === "player" ? "Seu Time" : "Adversário"}
                    </span>

                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-sm font-semibold text-slate-300 transition-colors hover:bg-slate-700"
                    >
                        Fechar
                    </button>
                </header>

                <div className="mt-4">
                    <button
                        type="button"
                        disabled={
                            movesLoading ||
                            movesList.length === 0 ||
                            (!isEditingSlot && isTeamFull)
                        }
                        onClick={handlePrimary}
                        className="w-full rounded-xl bg-emerald-500 px-4 py-3 text-base font-bold text-slate-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        {movesLoading
                            ? "Carregando golpes..."
                            : isEditingSlot
                              ? `Salvar Golpes (Slot ${slotIndex + 1})`
                              : isTeamFull
                                ? "Time Completo (6/6)"
                                : "Adicionar ao Time"}
                    </button>
                </div>

                <PokemonSummarySection
                    pokemon={safePokemon}
                    spriteUrl={spriteUrl}
                    types={summary.types}
                    stats={summary.stats}
                />

                <ActiveMoveSetSection
                    chosenCount={chosenMoves.length}
                    slots={slots}
                    hasMoves={movesList.length > 0}
                    onRandomize={handleRandomize}
                    onRemoveMove={handleRemoveMove}
                />

                {movesError.trim().length > 0 ? (
                    <p role="alert" className="mt-3 text-sm text-rose-300">
                        {movesError}
                    </p>
                ) : (
                    <></>
                )}

                <MoveCatalogSection
                    hasAnyMoves={movesList.length > 0}
                    groupedMoves={grouped}
                    groupBy={groupBy}
                    search={search}
                    learningFilter={learningFilter}
                    terrainFilter={terrainFilter}
                    learningIndex={learningIndex}
                    learningCounts={learningCounts}
                    totalMoves={movesList.length}
                    generation={generation}
                    selectedSet={selectedSet}
                    onSelectGroup={setGroupBy}
                    onSelectLearningFilter={setLearningFilter}
                    onSelectTerrainFilter={setTerrainFilter}
                    onSearchChange={setSearch}
                    onToggleMove={handleMoveCardClick}
                />

                <SlotPickerModal
                    pendingMove={pendingMove}
                    slots={slots}
                    onSelectSlot={handleAssignToSlot}
                    onClose={() => setPendingMove(EMPTY_MOVE_SLOT)}
                />
            </div>
        </div>
    );
}
