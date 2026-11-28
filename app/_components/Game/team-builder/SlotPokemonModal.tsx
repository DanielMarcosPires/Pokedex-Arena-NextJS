"use client";

import { useEffect, useMemo, useState } from "react";
import { getMoveTypeTheme } from "@/app/_game/battle/Moves/MoveStyles";
import type { SelectablePokemon } from "./PartySlotsPreview";
import { enrichMovesWithApiDetails } from "./moveDetailsLoader";
import { PokemonStatsChart, type PokemonStatBarItem } from "./PokemonStatsChart";
import { extractAvailableMoves, type PokemonMoveOption } from "./PokemonActionModal";

interface SlotPokemonModalProps {
    pokemon: SelectablePokemon | null;
    slotIndex: number | null;
    side: "player" | "enemy";
    currentMoves?: PokemonMoveOption[];
    onClose: () => void;
    onRemove: (slotIndex: number) => void;
    onSaveMoves?: (slotIndex: number, moves: PokemonMoveOption[]) => void;
}

function extractSlotSummary(pokemon: SelectablePokemon): {
    types: string[];
    stats: PokemonStatBarItem[];
} {
    const anyPoke = pokemon as unknown as Record<string, unknown>;
    const types: string[] = [];

    if (Array.isArray(anyPoke.types)) {
        for (const t of anyPoke.types) {
            if (typeof t === "string" && t.trim()) {
                types.push(t.trim());
            } else if (t && typeof t === "object") {
                const obj = t as Record<string, unknown>;
                if (typeof obj.name === "string" && obj.name.trim()) {
                    types.push(obj.name.trim());
                } else if (obj.type && typeof obj.type === "object") {
                    const inner = obj.type as Record<string, unknown>;
                    if (typeof inner.name === "string" && inner.name.trim()) {
                        types.push(inner.name.trim());
                    }
                }
            }
        }
    }

    const stats: PokemonStatBarItem[] = [];
    const statsSource =
        (anyPoke.stats && typeof anyPoke.stats === "object" && !Array.isArray(anyPoke.stats)
            ? (anyPoke.stats as Record<string, unknown>)
            : null) ||
        (typeof anyPoke.getStats === "function"
            ? ((anyPoke.getStats as () => unknown)() as Record<string, unknown>)
            : null);

    if (statsSource) {
        for (const [key, val] of Object.entries(statsSource)) {
            if (typeof val === "number" && Number.isFinite(val)) {
                stats.push({ label: key, value: val });
            } else if (val && typeof val === "object") {
                const statObj = val as Record<string, unknown>;
                const baseVal = statObj.base_stat ?? statObj.value ?? statObj.baseStat;
                const statName =
                    (statObj.stat && typeof statObj.stat === "object"
                        ? ((statObj.stat as Record<string, unknown>).name as string | undefined)
                        : undefined) ?? key;

                if (typeof baseVal === "number" && Number.isFinite(baseVal)) {
                    stats.push({ label: statName, value: baseVal });
                }
            }
        }
    }

    return { types, stats };
}

function formatMoveMeta(move: PokemonMoveOption): string {
    const parts: string[] = [];
    if (move.category) parts.push(move.category.toUpperCase());
    if (typeof move.power === "number") parts.push(`PWR ${move.power}`);
    if (typeof move.accuracy === "number") parts.push(`ACC ${move.accuracy}%`);
    return parts.length > 0 ? parts.join(" · ") : "Detalhes padrão";
}

export function SlotPokemonModal({
    pokemon,
    slotIndex,
    side,
    currentMoves,
    onClose,
    onRemove,
    onSaveMoves,
}: SlotPokemonModalProps) {
    const [movesList, setMovesList] = useState<PokemonMoveOption[]>([]);
    const [loadingMoves, setLoadingMoves] = useState(false);
    const [selectedMoveIds, setSelectedMoveIds] = useState<string[]>([]);

    const summaryData = useMemo(
        () => (pokemon ? extractSlotSummary(pokemon) : { types: [], stats: [] }),
        [pokemon]
    );

    useEffect(() => {
        if (!pokemon || slotIndex === null) {
            setMovesList([]);
            setSelectedMoveIds([]);
            setLoadingMoves(false);
            return;
        }

        let cancelled = false;
        const baseMoves = extractAvailableMoves(pokemon);

        const initialIds =
            currentMoves && currentMoves.length > 0
                ? currentMoves
                    .map(
                        (cm) =>
                            baseMoves.find(
                                (bm) => bm.name.toLowerCase() === cm.name.toLowerCase()
                            )?.id ?? cm.id
                    )
                    .slice(0, 4)
                : baseMoves.slice(0, 4).map((m) => m.id);

        setMovesList(baseMoves);
        setSelectedMoveIds(initialIds);
        setLoadingMoves(baseMoves.length > 0);

        enrichMovesWithApiDetails(baseMoves).then((enriched) => {
            if (cancelled) return;
            setMovesList(enriched);
            setSelectedMoveIds((prev) => {
                const validIds = new Set(enriched.map((m) => m.id));
                const kept = prev.filter((id) => validIds.has(id));
                return kept.length > 0 ? kept : enriched.slice(0, 4).map((m) => m.id);
            });
            setLoadingMoves(false);
        });

        return () => {
            cancelled = true;
        };
    }, [pokemon, slotIndex, currentMoves]);

    if (!pokemon || slotIndex === null) return null;

    const anyPoke = pokemon as unknown as {
        getSprites?: () => { front_default?: string } | undefined;
        sprites?: { front_default?: string };
    };
    const spriteUrl = anyPoke.getSprites?.()?.front_default ?? anyPoke.sprites?.front_default;
    const chosenMoves = movesList.filter((m) => selectedMoveIds.includes(m.id));

    function toggleMove(moveId: string) {
        setSelectedMoveIds((prev) => {
            if (prev.includes(moveId)) {
                return prev.filter((id) => id !== moveId);
            }
            if (prev.length >= 4) {
                return prev;
            }
            return [...prev, moveId];
        });
    }

    function handleRandomizeMoves() {
        if (movesList.length === 0) {
            setSelectedMoveIds([]);
            return;
        }
        const shuffled = [...movesList].sort(() => Math.random() - 0.5);
        setSelectedMoveIds(shuffled.slice(0, 4).map((m) => m.id));
    }

    function handleConfirmMoves() {
        if (slotIndex === null) return;
        onSaveMoves?.(slotIndex, chosenMoves);
        onClose();
    }

    function handleRemoveClick() {
        if (slotIndex === null) return;
        onRemove(slotIndex);
        onClose();
    }

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`Detalhes de ${pokemon.name}`}
        >
            <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 p-5 text-slate-100 shadow-2xl">
                <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
                    <div className="flex items-center gap-3.5">
                        {spriteUrl && (
                            <img
                                src={spriteUrl}
                                alt={pokemon.name}
                                className="h-20 w-20 rounded-lg border border-slate-800 bg-slate-950 object-contain p-1.5"
                            />
                        )}
                        <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                    className={`inline-block rounded px-2 py-0.5 text-[11px] font-bold uppercase ${side === "player"
                                            ? "bg-sky-500/20 text-sky-300"
                                            : "bg-rose-500/20 text-rose-300"
                                        }`}
                                >
                                    {side === "player" ? "Seu Time" : "Adversário"}
                                </span>
                                <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                                    Slot {slotIndex + 1}
                                </span>
                            </div>
                            <h3 className="mt-1 text-xl font-bold capitalize text-white">
                                {pokemon.name}
                            </h3>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-300 hover:bg-slate-700"
                    >
                        Fechar
                    </button>
                </div>

                {/* Gráfico de Sumário */}
                <div className="mt-4">
                    <PokemonStatsChart
                        types={summaryData.types}
                        stats={summaryData.stats}
                    />
                </div>

                {/* Escolha de Golpes + Aleatorizar */}
                <div className="mt-5 border-t border-slate-800 pt-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h4 className="text-sm font-bold text-white">
                                Golpes Selecionados ({chosenMoves.length}/4)
                            </h4>
                            <p className="text-xs text-slate-400">
                                {loadingMoves
                                    ? "A carregar tipos e detalhes dos golpes..."
                                    : "Escolha até 4 golpes ou sorteie automaticamente."}
                            </p>
                        </div>

                        <button
                            type="button"
                            disabled={movesList.length === 0}
                            onClick={handleRandomizeMoves}
                            className="rounded-md border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            Aleatorizar Golpes
                        </button>
                    </div>

                    {chosenMoves.length > 0 && (
                        <div className="mb-3 rounded-lg border border-sky-500/30 bg-slate-950/75 p-2.5">
                            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-sky-300">
                                Golpes Ativos no Set
                            </p>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {chosenMoves.map((move) => {
                                    const theme = getMoveTypeTheme(move.type ?? "normal");
                                    return (
                                        <button
                                            key={`slot-selected-${move.id}`}
                                            type="button"
                                            onClick={() => toggleMove(move.id)}
                                            title="Clique para remover este golpe"
                                            className={`flex flex-col justify-between gap-1 rounded-md border p-2.5 text-left transition hover:brightness-110 ${theme.border} ${theme.cardSelectedBg}`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="truncate text-xs font-bold capitalize text-white">
                                                    {move.name}
                                                </span>
                                                <span
                                                    className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${theme.badge}`}
                                                >
                                                    {move.type || "normal"}
                                                </span>
                                            </div>
                                            <span className="text-[11px] text-slate-300">
                                                {formatMoveMeta(move)} · Remover
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {movesList.length > 0 && (
                        <div className="grid max-h-56 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                            {movesList.map((move) => {
                                const isChecked = selectedMoveIds.includes(move.id);
                                const cannotPickMore = !isChecked && selectedMoveIds.length >= 4;
                                const theme = getMoveTypeTheme(move.type ?? "normal");

                                return (
                                    <button
                                        key={`slot-opt-${move.id}`}
                                        type="button"
                                        disabled={cannotPickMore}
                                        onClick={() => toggleMove(move.id)}
                                        className={`flex flex-col justify-between gap-1.5 rounded-lg border p-2.5 text-left text-xs transition ${isChecked
                                                ? `${theme.border} ${theme.cardSelectedBg} ring-1 ring-sky-400 text-white`
                                                : `border-slate-800 bg-slate-800/60 text-slate-300 hover:border-slate-600 disabled:opacity-40`
                                            }`}
                                    >
                                        <div className="flex w-full items-center justify-between gap-2">
                                            <span className="truncate text-xl font-semibold capitalize text-white">
                                                {move.name}
                                            </span>
                                            <span
                                                className={`shrink-0 rounded border px-1.5 py-0.5 text-sm font-bold uppercase ${theme.badge}`}
                                            >
                                                {move.type || "normal"}
                                            </span>
                                        </div>

                                        <div className="flex w-full items-center justify-between gap-2 text-sm text-slate-300">
                                            <span>{formatMoveMeta(move)}</span>
                                            <span className="font-semibold text-sky-300">
                                                {isChecked ? "Selecionado" : "Escolher"}
                                            </span>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Rodapé: Remover Pokémon + Salvar Golpes */}
                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-4">
                    <button
                        type="button"
                        onClick={handleRemoveClick}
                        className="rounded-lg bg-rose-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-400"
                    >
                        Remover Pokémon
                    </button>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            onClick={handleConfirmMoves}
                            className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
                        >
                            Salvar Golpes
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}