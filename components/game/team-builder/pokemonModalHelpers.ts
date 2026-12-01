import { getMoveTypeTheme } from "@/game/battle/Moves/MoveStyles";
import type { BattleMove } from "@/game/battle/BattleRules";
import type { SelectablePokemon } from "./PartySlotsPreview";
import type { PokemonStatBarItem } from "./PokemonStatsChart";

export interface PokemonMoveOption
    extends Pick<
        BattleMove,
        | "target"
        | "selfBoost"
        | "selfBoosts"
        | "targetDebuff"
        | "targetDebuffs"
        | "statusEffect"
        | "healRatio"
        | "drainRatio"
        | "recoilRatio"
        | "minHits"
        | "maxHits"
        | "criticalStage"
    > {
    id: string;
    name: string;
    type?: string;
    power?: number | null;
    accuracy?: number | null;
    category?: string;
    priority?: number;
    terrainEffect?: string;
    description?: string;
}

export type GroupByMode = "elementType" | "moveType" | "priority" | "terrain";

export const MAX_MOVES = 4;

const PRIORITY_BY_SLUG: Record<string, number> = {
    protect: 4,
    detect: 4,
    "extreme-speed": 2,
    "quick-attack": 1,
    "aqua-jet": 1,
    "mach-punch": 1,
    "bullet-punch": 1,
    "ice-shard": 1,
    "shadow-sneak": 1,
    "fake-out": 1,
    "vital-throw": -1,
    "trick-room": -7,
};

const TERRAIN_BY_SLUG: Record<string, string> = {
    earthquake: "Terreno Sísmico / Rachaduras no Campo",
    magnitude: "Terreno Sísmico / Tremor de Campo",
    surf: "Campo Alagado / Ondas na Arena",
    "electric-terrain": "Terreno Elétrico",
    "grassy-terrain": "Terreno de Grama",
    "misty-terrain": "Terreno de Névoa",
    "psychic-terrain": "Terreno Psíquico",
};

export const GROUP_OPTIONS: Array<{ id: GroupByMode; label: string }> = [
    { id: "elementType", label: "Tipos do Elemento" },
    { id: "moveType", label: "Tipo do Golpe" },
    { id: "priority", label: "Níveis de Prioridade" },
    { id: "terrain", label: "Terreno que Muda o Jogo" },
];

const toSlug = (v: string) =>
    v.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function readStr(val: unknown): string | undefined {
    if (typeof val === "string" && val.trim()) return val.trim().toLowerCase();
    if (val && typeof val === "object") {
        const o = val as Record<string, unknown>;
        if (typeof o.name === "string" && o.name.trim()) return o.name.trim().toLowerCase();
        if (o.type) return readStr(o.type);
    }
    return undefined;
}

function pickFromObjects(
    raw: Record<string, unknown>,
    nested: Record<string, unknown>,
    keys: string[]
): unknown {
    for (const k of keys) {
        if (nested[k] !== undefined) return nested[k];
        if (raw[k] !== undefined) return raw[k];
    }
    return undefined;
}

function resolveMoveType(raw: Record<string, unknown>, nested: Record<string, unknown>): string {
    for (const fn of ["getType", "getMoveType", "getElementType"]) {
        for (const obj of [nested, raw]) {
            if (typeof obj[fn] === "function") {
                const res = readStr((obj[fn] as () => unknown)());
                if (res) return res;
            }
        }
    }
    return (
        readStr(pickFromObjects(raw, nested, ["type", "moveType", "elementType", "tipo"])) ??
        "normal"
    );
}

export function extractAvailableMoves(pokemon: SelectablePokemon): PokemonMoveOption[] {
    const anyPoke = pokemon as unknown as Record<string, unknown>;
    const rawMoves =
        (Array.isArray(anyPoke.moves) && anyPoke.moves) ||
        (typeof anyPoke.getMoves === "function" && (anyPoke.getMoves as () => unknown[])()) ||
        [];

    return rawMoves.map((m, idx) => {
        if (typeof m === "string") {
            const slug = toSlug(m);
            return {
                id: `${m}-${idx}`,
                name: m,
                type: "normal",
                priority: PRIORITY_BY_SLUG[slug] ?? 0,
                terrainEffect: TERRAIN_BY_SLUG[slug],
            };
        }

        const raw = (m && typeof m === "object" ? m : {}) as Record<string, unknown>;
        const nested =
            raw.move && typeof raw.move === "object"
                ? (raw.move as Record<string, unknown>)
                : raw;

        const name = String(nested.name ?? raw.name ?? `Golpe ${idx + 1}`);
        const slug = toSlug(String(nested.id ?? raw.id ?? name));
        const rawPower = pickFromObjects(raw, nested, ["power", "basePower"]);
        const rawAcc = pickFromObjects(raw, nested, ["accuracy"]);
        const rawPrio = pickFromObjects(raw, nested, ["priority"]);
        const descVal = pickFromObjects(raw, nested, ["description", "effect", "flavorText"]);
        const description = typeof descVal === "string" ? descVal : undefined;
        const terrainVal =
            readStr(pickFromObjects(raw, nested, ["terrainEffect", "terrain"])) ??
            TERRAIN_BY_SLUG[slug] ??
            (slug.includes("terrain") ||
            slug.includes("quake") ||
            (description && /terrain|terreno|campo|arena/i.test(description))
                ? "Altera / Interage com o Terreno"
                : undefined);

        return {
            id: String(nested.id ?? raw.id ?? name ?? `move-${idx}`),
            name,
            type: resolveMoveType(raw, nested),
            power: typeof rawPower === "number" ? rawPower : null,
            accuracy: typeof rawAcc === "number" ? rawAcc : null,
            category: readStr(
                pickFromObjects(raw, nested, ["category", "damage_class", "damageClass"])
            ),
            priority: typeof rawPrio === "number" ? rawPrio : (PRIORITY_BY_SLUG[slug] ?? 0),
            terrainEffect: terrainVal,
            description,
        };
    });
}

export function extractSummary(pokemon: SelectablePokemon): {
    types: string[];
    stats: PokemonStatBarItem[];
} {
    const anyPoke = pokemon as unknown as Record<string, unknown>;
    const types: string[] = [];

    if (Array.isArray(anyPoke.types)) {
        for (const t of anyPoke.types) {
            const label =
                typeof t === "string"
                    ? t.trim()
                    : t && typeof t === "object"
                      ? ((t as Record<string, unknown>).name as string | undefined) ??
                        (((t as Record<string, unknown>).type as Record<string, unknown> | undefined)
                            ?.name as string | undefined)
                      : undefined;
            if (label?.trim()) types.push(label.trim());
        }
    }

    const stats: PokemonStatBarItem[] = [];
    const src =
        (anyPoke.stats && typeof anyPoke.stats === "object" && !Array.isArray(anyPoke.stats)
            ? (anyPoke.stats as Record<string, unknown>)
            : null) ||
        (typeof anyPoke.getStats === "function"
            ? ((anyPoke.getStats as () => unknown)() as Record<string, unknown>)
            : null);

    if (src) {
        for (const [key, val] of Object.entries(src)) {
            if (typeof val === "number" && Number.isFinite(val)) {
                stats.push({ label: key, value: val });
            } else if (val && typeof val === "object") {
                const o = val as Record<string, unknown>;
                const base = o.base_stat ?? o.value ?? o.baseStat;
                const name =
                    (o.stat && typeof o.stat === "object"
                        ? ((o.stat as Record<string, unknown>).name as string | undefined)
                        : undefined) ?? key;
                if (typeof base === "number" && Number.isFinite(base)) {
                    stats.push({ label: name, value: base });
                }
            }
        }
    }

    return { types, stats };
}

export function getCategoryStyle(category?: string): { label: string; cls: string } {
    const c = (category ?? "").trim().toLowerCase();
    if (c === "physical" || c === "físico" || c === "fisico") {
        return {
            label: "FÍSICO",
            cls: "border-orange-400/50 bg-orange-500/20 text-orange-200",
        };
    }
    if (c === "special" || c === "especial") {
        return {
            label: "ESPECIAL",
            cls: "border-purple-400/50 bg-purple-500/20 text-purple-200",
        };
    }
    if (c === "status") {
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
        parts.push(`PRIO ${move.priority > 0 ? `+${move.priority}` : move.priority}`);
    }
    return parts.length ? parts.join(" · ") : "Set ativo";
}

export function getMoveTheme(move: PokemonMoveOption) {
    return getMoveTypeTheme(move.type ?? "normal");
}

export function buildGroups(moves: PokemonMoveOption[], mode: GroupByMode) {
    const map = new Map<string, { key: string; title: string; items: PokemonMoveOption[] }>();
    const add = (key: string, title: string, move: PokemonMoveOption) => {
        const g = map.get(key);
        if (g) g.items.push(move);
        else map.set(key, { key, title, items: [move] });
    };

    for (const move of moves) {
        if (mode === "moveType") {
            const c = (move.category ?? "").trim().toLowerCase();
            if (c === "physical" || c === "físico" || c === "fisico") {
                add("physical", "Physical (Físico)", move);
            } else if (c === "special" || c === "especial") {
                add("special", "Special (Especial)", move);
            } else if (c === "status") {
                add("status", "Status", move);
            } else {
                add("other", "Outras Categorias", move);
            }
        } else if (mode === "elementType") {
            const elem = (move.type || "normal").trim().toLowerCase();
            add(elem, `Elemento: ${elem.toUpperCase()}`, move);
        } else if (mode === "priority") {
            const p = move.priority ?? 0;
            const title =
                p >= 2
                    ? `Prioridade Alta (+${p})`
                    : p === 1
                      ? "Prioridade Positiva (+1)"
                      : p < 0
                        ? `Prioridade Negativa (${p})`
                        : "Prioridade Normal (0)";
            add(`prio-${p}`, title, move);
        } else {
            add(
                move.terrainEffect ? "terrain-yes" : "terrain-no",
                move.terrainEffect ? "Altera / Interage com Terreno" : "Sem Efeito de Terreno",
                move
            );
        }
    }

    const groups = Array.from(map.values());
    if (mode === "priority") {
        groups.sort(
            (a, b) => Number(b.key.replace("prio-", "")) - Number(a.key.replace("prio-", ""))
        );
    }
    return groups;
}