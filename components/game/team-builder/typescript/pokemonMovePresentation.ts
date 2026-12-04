import { getMoveTypeTheme } from "@/game/battle/Moves/MoveStyles";
import type { GroupByMode, PokemonMoveOption } from "./pokemonMoveExtraction";

export type NormalizedCategory = "physical" | "special" | "status" | "other";

export function normalizeMoveCategory(category?: string): NormalizedCategory {
    const normalized = (category ?? "").trim().toLowerCase();
    if (
        normalized === "physical" ||
        normalized === "físico" ||
        normalized === "fisico"
    ) {
        return "physical";
    }
    if (normalized === "special" || normalized === "especial") {
        return "special";
    }
    if (normalized === "status") {
        return "status";
    }
    return "other";
}

export function getCategoryStyle(category?: string): { label: string; cls: string } {
    const normalized = normalizeMoveCategory(category);
    if (normalized === "physical") {
        return {
            label: "FÍSICO",
            cls: "border-orange-400/50 bg-orange-500/20 text-orange-200",
        };
    }
    if (normalized === "special") {
        return {
            label: "ESPECIAL",
            cls: "border-purple-400/50 bg-purple-500/20 text-purple-200",
        };
    }
    if (normalized === "status") {
        return {
            label: "STATUS",
            cls: "border-cyan-400/45 bg-cyan-500/15 text-cyan-200",
        };
    }
    return {
        label: (category || "GOLPE").toUpperCase(),
        cls: "border-slate-500/50 bg-slate-700/60 text-slate-200",
    };
}

export function formatMeta(move: PokemonMoveOption): string {
    const parts: string[] = [];
    if (typeof move.power === "number") parts.push(`Power: ${move.power}`);
    if (typeof move.accuracy === "number") parts.push(`ACC ${move.accuracy}%`);
    if (typeof move.priority === "number" && move.priority !== 0) {
        const sign = move.priority > 0 ? `+${move.priority}` : `${move.priority}`;
        parts.push(`PRIO ${sign}`);
    }
    return parts.length > 0 ? parts.join(" · ") : "Set ativo";
}

export function getMoveTheme(move: PokemonMoveOption) {
    return getMoveTypeTheme(move.type ?? "normal");
}

function getPriorityGroupTitle(priority: number): string {
    if (priority >= 2) return `Prioridade Alta (+${priority})`;
    if (priority === 1) return "Prioridade Positiva (+1)";
    if (priority < 0) return `Prioridade Negativa (${priority})`;
    return "Prioridade Normal (0)";
}

function getCategoryGroupEntry(category?: string): { key: string; title: string } {
    const normalized = normalizeMoveCategory(category);
    if (normalized === "physical") return { key: "physical", title: "Physical (Físico)" };
    if (normalized === "special") return { key: "special", title: "Special (Especial)" };
    if (normalized === "status") return { key: "status", title: "Status" };
    return { key: "other", title: "Outras Categorias" };
}

export function buildGroups(moves: PokemonMoveOption[], mode: GroupByMode) {
    const map = new Map<
        string,
        { key: string; title: string; items: PokemonMoveOption[] }
    >();

    const add = (key: string, title: string, move: PokemonMoveOption) => {
        const existing = map.get(key);
        if (existing) {
            existing.items.push(move);
            return;
        }
        map.set(key, { key, title, items: [move] });
    };

    for (const move of moves) {
        if (mode === "moveType") {
            const entry = getCategoryGroupEntry(move.category);
            add(entry.key, entry.title, move);
        } else if (mode === "elementType") {
            const elem = (move.type || "normal").trim().toLowerCase();
            add(elem, `Elemento: ${elem.toUpperCase()}`, move);
        } else if (mode === "priority") {
            const priority = move.priority ?? 0;
            add(`prio-${priority}`, getPriorityGroupTitle(priority), move);
        } else {
            const hasTerrain = Boolean(move.terrainEffect);
            add(
                hasTerrain ? "terrain-yes" : "terrain-no",
                hasTerrain ? "Altera / Interage com Terreno" : "Sem Efeito de Terreno",
                move
            );
        }
    }

    const groups = Array.from(map.values());
    if (mode === "priority") {
        groups.sort(
            (a, b) =>
                Number(b.key.replace("prio-", "")) - Number(a.key.replace("prio-", ""))
        );
    }
    return groups;
}