"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getMoveTypeTheme } from "@/game/battle/Moves/MoveStyles";
import type { SelectablePokemon } from "./PartySlotsPreview";
import { enrichMovesWithApiDetails } from "./moveDetailsLoader";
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
} from "./pokemonModalHelpers";

export type { PokemonMoveOption } from "./pokemonModalHelpers";
export { extractAvailableMoves } from "./pokemonModalHelpers";

interface PokemonActionModalProps {
    pokemon: SelectablePokemon | null;
    targetSide: "player" | "enemy";
    isTeamFull: boolean;
    slotIndex?: number | null;
    initialMoveIds?: string[];
    onClose: () => void;
    onConfirmAdd: (pokemon: SelectablePokemon, selectedMoves: PokemonMoveOption[]) => void;
    onConfirmUpdateSlot?: (
        targetSide: "player" | "enemy",
        slotIndex: number,
        selectedMoves: PokemonMoveOption[]
    ) => void;
}

function getPokemonSprite(pokemon: SelectablePokemon): string | undefined {
    const poke = pokemon as unknown as {
        getSprites?: () => { front_default?: string } | undefined;
        sprites?: { front_default?: string };
    };
    return poke.getSprites?.()?.front_default ?? poke.sprites?.front_default;
}

function PokemonSummarySection({
    pokemon,
    spriteUrl,
    types,
    stats,
}: {
    pokemon: SelectablePokemon;
    spriteUrl?: string;
    types: string[];
    stats: ReturnType<typeof extractSummary>["stats"];
}) {
    return (
        <section
            aria-label={`Resumo de ${pokemon.name}`}
            className="mt-4 grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12"
        >
            <div className="flex h-full flex-col items-center justify-center gap-4 rounded-xl border border-slate-800 bg-slate-950/75 p-4 sm:flex-row lg:col-span-5">
                {spriteUrl && (
                    <img
                        src={spriteUrl}
                        alt={pokemon.name}
                        className="h-32 w-32 shrink-0 object-contain drop-shadow-[0_8px_16px_rgba(0,0,0,0.6)]"
                    />
                )}

                <div className="min-w-0 flex-1 text-center sm:text-left">
                    <h2 className="truncate text-2xl font-bold capitalize text-white">
                        {pokemon.name}
                    </h2>

                    {types.length > 0 && (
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
                    )}
                </div>
            </div>

            <div className="flex h-full flex-col justify-center lg:col-span-7 [&>div]:h-full">
                <PokemonStatsChart types={types} stats={stats} />
            </div>
        </section>
    );
}

function ActiveMoveSetSection({
    sectionRef,
    chosenMoves,
    slots,
    hasMoves,
    onRandomize,
    onRemoveMove,
}: {
    sectionRef: React.RefObject<HTMLElement | null>;
    chosenMoves: PokemonMoveOption[];
    slots: Array<PokemonMoveOption | null>;
    hasMoves: boolean;
    onRandomize: () => void;
    onRemoveMove: (id: string) => void;
}) {
    return (
        <section
            ref={sectionRef}
            aria-label="Golpes selecionados"
            className="mt-5 border-t border-slate-800 pt-4"
        >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h3 className="text-base font-bold text-white">
                        Golpes Selecionados ({chosenMoves.length}/{MAX_MOVES})
                    </h3>
                    <p className="text-sm text-slate-400">
                        Marque até 4 golpes ou sorteie automaticamente.
                    </p>
                </div>

                <button
                    type="button"
                    disabled={!hasMoves}
                    onClick={onRandomize}
                    className="rounded-lg border border-amber-400/50 bg-amber-500/15 px-3.5 py-2 text-lg font-semibold text-amber-200 transition-colors hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                >
                    Embaralhar Golpes
                </button>
            </div>

            <div className="mb-4 rounded-xl border border-sky-500/30 bg-slate-950/75 p-3.5">
                <h4 className="mb-2.5 text-sm font-bold uppercase tracking-wider text-sky-300">
                    Golpes Ativos no Set
                </h4>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {slots.map((move, idx) => {
                        if (!move) {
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
            </div>
        </section>
    );
}

function MoveCatalogSection({
    hasAnyMoves,
    groupedMoves,
    groupBy,
    search,
    selectedSet,
    isAtLimit,
    onSelectGroup,
    onSearchChange,
    onToggleMove,
}: {
    hasAnyMoves: boolean;
    groupedMoves: ReturnType<typeof buildGroups>;
    groupBy: GroupByMode;
    search: string;
    selectedSet: Set<string>;
    isAtLimit: boolean;
    onSelectGroup: (mode: GroupByMode) => void;
    onSearchChange: (value: string) => void;
    onToggleMove: (id: string) => void;
}) {
    if (!hasAnyMoves) {
        return (
            <p className="rounded-lg border border-slate-800 bg-slate-950/50 p-3.5 text-sm text-slate-400">
                Nenhum golpe listado neste objeto Pokémon; os golpes padrão da conversão serão usados.
            </p>
        );
    }

    return (
        <section aria-label="Lista de golpes disponíveis">
            <div className="mb-4 space-y-2.5">
                <nav aria-label="Agrupar golpes por" className="flex flex-wrap gap-2">
                    {GROUP_OPTIONS.map((opt) => (
                        <button
                            key={opt.id}
                            type="button"
                            onClick={() => onSelectGroup(opt.id)}
                            className={`rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors ${groupBy === opt.id
                                    ? "border-sky-400 bg-sky-500/20 text-sky-200"
                                    : "border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-500"
                                }`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </nav>

                <div className="flex items-center gap-2">
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => onSearchChange(e.target.value)}
                        placeholder="Pesquisar golpe pelo nome..."
                        aria-label="Pesquisar golpe pelo nome"
                        className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-400 outline-none transition-colors focus:border-sky-400"
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => onSearchChange("")}
                            className="shrink-0 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-sm font-semibold text-slate-300 transition-colors hover:bg-slate-700"
                        >
                            Limpar
                        </button>
                    )}
                </div>
            </div>

            {!groupedMoves.length ? (
                <p className="rounded-lg border border-slate-800 bg-slate-950/50 p-3.5 text-sm text-slate-400">
                    Nenhum golpe encontrado para &ldquo;{search}&rdquo;.
                </p>
            ) : (
                <div className="space-y-5">
                    {groupedMoves.map((group) => (
                        <div key={group.key} className="space-y-2.5">
                            <div className="flex items-center justify-between border-b border-slate-800/90 pb-1.5">
                                <h4 className="text-sm font-bold uppercase tracking-wider text-sky-300">
                                    {group.title}
                                </h4>
                                <span className="text-xs text-slate-400">
                                    {group.items.length} {group.items.length === 1 ? "golpe" : "golpes"}
                                </span>
                            </div>

                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                {group.items.map((move) => {
                                    const checked = selectedSet.has(move.id);
                                    return (
                                        <MoveCard
                                            key={move.id}
                                            move={move}
                                            isChecked={checked}
                                            disabled={!checked && isAtLimit}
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

export function PokemonActionModal({
    pokemon,
    targetSide,
    isTeamFull,
    slotIndex,
    initialMoveIds,
    onClose,
    onConfirmAdd,
    onConfirmUpdateSlot,
}: PokemonActionModalProps) {
    const [movesList, setMovesList] = useState<PokemonMoveOption[]>([]);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [search, setSearch] = useState("");
    const [groupBy, setGroupBy] = useState<GroupByMode>("elementType");
    const [isActiveSetVisible, setIsActiveSetVisible] = useState(true);

    const dialogScrollRef = useRef<HTMLDivElement | null>(null);
    const activeSetRef = useRef<HTMLElement | null>(null);

    const summary = useMemo(
        () => (pokemon ? extractSummary(pokemon) : { types: [], stats: [] }),
        [pokemon]
    );

    useEffect(() => {
        if (!pokemon) {
            setMovesList([]);
            setSelectedIds([]);
            setSearch("");
            setIsActiveSetVisible(true);
            return;
        }

        let cancelled = false;
        const base = extractAvailableMoves(pokemon);
        const seedIds =
            initialMoveIds && initialMoveIds.length > 0
                ? initialMoveIds.slice(0, MAX_MOVES)
                : base.slice(0, MAX_MOVES).map((m) => m.id);

        setSearch("");
        setMovesList(base);
        setSelectedIds(seedIds);

        enrichMovesWithApiDetails(base)
            .then((enriched) => {
                if (cancelled || !Array.isArray(enriched) || enriched.length === 0) return;
                setMovesList(enriched);
                const validIds = new Set(enriched.map((m) => m.id));
                setSelectedIds((prev) => {
                    const source = prev.length > 0 ? prev : seedIds;
                    const kept = source.filter((id) => validIds.has(id)).slice(0, MAX_MOVES);
                    return kept.length > 0 ? kept : enriched.slice(0, MAX_MOVES).map((m) => m.id);
                });
            })
            .catch(() => { });

        return () => {
            cancelled = true;
        };
    }, [pokemon, initialMoveIds]);

    const grouped = useMemo(() => {
        const q = search.trim().toLowerCase();
        const filtered = q
            ? movesList.filter(
                (m) => m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q)
            )
            : movesList;
        return buildGroups(filtered, groupBy);
    }, [movesList, search, groupBy]);

    const toggleMove = useCallback((id: string) => {
        setSelectedIds((prev) => {
            if (prev.includes(id)) return prev.filter((x) => x !== id);
            return prev.length >= MAX_MOVES ? prev : [...prev, id];
        });
    }, []);

    const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
    const chosenMoves = useMemo(
        () => movesList.filter((m) => selectedSet.has(m.id)).slice(0, MAX_MOVES),
        [movesList, selectedSet]
    );

    useEffect(() => {
        const rootEl = dialogScrollRef.current;
        const targetEl = activeSetRef.current;

        if (!pokemon || !rootEl || !targetEl) {
            setIsActiveSetVisible(true);
            return;
        }

        const observer = new IntersectionObserver(
            (entries) => {
                const entry = entries[0];
                if (entry) {
                    setIsActiveSetVisible(entry.isIntersecting);
                }
            },
            {
                root: rootEl,
                threshold: 0.05,
            }
        );

        observer.observe(targetEl);
        return () => observer.disconnect();
    }, [pokemon, chosenMoves.length, movesList.length]);

    function scrollToActiveSet() {
        activeSetRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    if (!pokemon) return null;

    const spriteUrl = getPokemonSprite(pokemon);
    const slots = Array.from({ length: MAX_MOVES }, (_, i) => chosenMoves[i] ?? null);
    const isEditingSlot =
        typeof slotIndex === "number" && slotIndex >= 0 && Boolean(onConfirmUpdateSlot);

    function handlePrimary() {
        if (isEditingSlot) {
            onConfirmUpdateSlot!(targetSide, slotIndex!, chosenMoves);
            onClose();
            return;
        }
        if (isTeamFull) return;
        onConfirmAdd(pokemon!, chosenMoves);
        onClose();
    }

    function handleRandomize() {
        if (!movesList.length) return setSelectedIds([]);
        const shuffled = [...movesList].sort(() => Math.random() - 0.5);
        setSelectedIds(shuffled.slice(0, MAX_MOVES).map((m) => m.id));
    }

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4"
            role="presentation"
        >
            <div
                ref={dialogScrollRef}
                role="dialog"
                aria-modal="true"
                aria-label={`Opções de ${pokemon.name}`}
                className="relative max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-2xl border border-slate-700/80 bg-slate-900 p-5 text-sm text-slate-100 shadow-2xl"
            >
                {!isActiveSetVisible && (
                    <div className="sticky top-0 z-20 mb-3 rounded-xl border border-sky-500/30 bg-slate-950/95 p-3 shadow-xl backdrop-blur">
                        <div className="mb-2 flex items-center justify-between gap-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-sky-300">
                                Golpes Ativos no Set ({chosenMoves.length}/{MAX_MOVES})
                            </span>
                            <button
                                type="button"
                                onClick={scrollToActiveSet}
                                className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800/90 px-2.5 py-1 text-xs font-semibold text-slate-200 transition-colors hover:border-sky-400 hover:text-white"
                            >
                                Ir ao Set
                            </button>
                        </div>

                        {chosenMoves.length === 0 ? (
                            <p className="rounded-lg border border-dashed border-slate-800 bg-slate-900/50 px-3 py-2 text-xs text-slate-400">
                                Nenhum golpe selecionado no momento.
                            </p>
                        ) : (
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {chosenMoves.map((move, idx) => {
                                    const theme = getMoveTheme(move);
                                    return (
                                        <button
                                            key={`floating-${move.id}-${idx}`}
                                            type="button"
                                            onClick={() => toggleMove(move.id)}
                                            title="Clique para remover este golpe"
                                            className={`flex cursor-pointer flex-col justify-between gap-1.5 rounded-lg border px-3 py-2 text-left transition-opacity hover:opacity-85 ${theme.border} ${theme.cardSelectedBg}`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="truncate text-sm font-bold capitalize text-white">
                                                    {move.name}
                                                </span>
                                                <MoveBadges move={move} />
                                            </div>
                                            <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
                                                <span>{formatMeta(move)}</span>
                                                <span className="ml-auto font-semibold text-rose-200">
                                                    Remover
                                                </span>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                <header className="flex items-center justify-between gap-4 border-b border-slate-800 pb-4">
                    <span
                        className={`inline-block rounded px-3 py-1 text-xs font-bold uppercase ${targetSide === "player"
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
                        disabled={!isEditingSlot && isTeamFull}
                        onClick={handlePrimary}
                        className="w-full rounded-xl bg-emerald-500 px-4 py-3 text-base font-bold text-slate-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        {isEditingSlot
                            ? `Salvar Golpes (Slot ${slotIndex! + 1})`
                            : isTeamFull
                                ? "Time Completo (6/6)"
                                : "Adicionar ao Time"}
                    </button>
                </div>

                <PokemonSummarySection
                    pokemon={pokemon}
                    spriteUrl={spriteUrl}
                    types={summary.types}
                    stats={summary.stats}
                />

                <ActiveMoveSetSection
                    sectionRef={activeSetRef}
                    chosenMoves={chosenMoves}
                    slots={slots}
                    hasMoves={movesList.length > 0}
                    onRandomize={handleRandomize}
                    onRemoveMove={toggleMove}
                />

                <MoveCatalogSection
                    hasAnyMoves={movesList.length > 0}
                    groupedMoves={grouped}
                    groupBy={groupBy}
                    search={search}
                    selectedSet={selectedSet}
                    isAtLimit={selectedIds.length >= MAX_MOVES}
                    onSelectGroup={setGroupBy}
                    onSearchChange={setSearch}
                    onToggleMove={toggleMove}
                />
            </div>
        </div>
    );
}