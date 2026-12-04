"use client";

import { useMemo, useState } from "react";
import type { SelectablePokemon } from "./PartySlotsPreview";

interface PokemonPickerModalProps {
    isOpen: boolean;
    side: "player" | "enemy";
    pool: readonly SelectablePokemon[];
    onSelect: (pokemon: SelectablePokemon) => void;
    onClose: () => void;
}

function readPokemonSprite(poke: SelectablePokemon): string {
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

export function PokemonPickerModal({
    isOpen,
    side,
    pool,
    onSelect,
    onClose,
}: PokemonPickerModalProps) {
    const [search, setSearch] = useState("");

    const filteredPool = useMemo(() => {
        const query = search.trim().toLowerCase();
        if (query.length === 0) {
            const allItems: SelectablePokemon[] = [];
            for (let i = 0; i < pool.length; i += 1) {
                allItems.push(pool[i]);
            }
            return allItems;
        }

        const matched: SelectablePokemon[] = [];
        for (let i = 0; i < pool.length; i += 1) {
            const poke = pool[i];
            if (poke.name.toLowerCase().includes(query)) {
                matched.push(poke);
            }
        }
        return matched;
    }, [pool, search]);

    if (!isOpen) return <></>;

    const isEnemy = side === "enemy";
    const badgeClass = isEnemy
        ? "bg-rose-500/20 text-rose-300"
        : "bg-sky-500/20 text-sky-300";

    const cards: React.ReactNode[] = [];
    for (let idx = 0; idx < filteredPool.length; idx += 1) {
        const poke = filteredPool[idx];
        const spriteUrl = readPokemonSprite(poke);
        const idPart =
            typeof poke.id === "number" || typeof poke.id === "string"
                ? String(poke.id)
                : "0";

        cards.push(
            <button
                key={`${idPart}-${poke.name}-${idx}`}
                type="button"
                onClick={() => onSelect(poke)}
                className="flex flex-col items-center rounded-xl border border-slate-800 bg-slate-800/60 p-3 text-center transition hover:border-sky-400/70 hover:bg-slate-800"
            >
                {spriteUrl.length > 0 ? (
                    <img
                        src={spriteUrl}
                        alt={poke.name}
                        className="h-24 w-24 object-contain"
                    />
                ) : null}
                <span className="mt-2 w-full truncate text-sm font-semibold text-white capitalize">
                    {poke.name}
                </span>
            </button>
        );
    }

    return (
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
                            className={`inline-block rounded px-2.5 py-0.5 text-xs font-bold uppercase ${badgeClass}`}
                        >
                            {isEnemy ? "Adversário" : "Seu Time"}
                        </span>
                        <h3 className="mt-1 text-lg font-bold text-white">
                            Selecione um Pokémon
                        </h3>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-sm font-semibold text-slate-300 transition hover:bg-slate-700"
                    >
                        Fechar
                    </button>
                </div>

                <input
                    type="text"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Buscar Pokémon pelo nome..."
                    autoFocus
                    className="mb-4 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-400 outline-none focus:border-sky-400"
                />

                <div className="grid grid-cols-2 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4">
                    {cards}
                </div>
            </div>
        </div>
    );
}