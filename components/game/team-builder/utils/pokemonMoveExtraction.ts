import type { BattleMove } from "@/game/battle/BattleRules";
import type { SelectablePokemon } from "../PartySlotsPreview";
import type { PokemonStatBarItem } from "../PokemonStatsChart";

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
    type: string;
    power: number;
    accuracy: number;
    category: string;
    priority: number;
    terrainEffect: string;
    description: string;
}

export type GroupByMode = "elementType" | "moveType" | "priority" | "terrain";

export const MAX_MOVES = 4;

export const GROUP_OPTIONS: Array<{ id: GroupByMode; label: string }> = [
    { id: "elementType", label: "Tipos do Elemento" },
    { id: "moveType", label: "Categoria do Golpe" },
    { id: "priority", label: "Níveis de Prioridade" },
    { id: "terrain", label: "Terreno que Muda o Jogo" },
];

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

const EMPTY_MOVE_EFFECT_FIELDS: Pick<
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
> = {
    target: "enemy",
    selfBoost: { stat: "attack", stages: 0 },
    selfBoosts: [],
    targetDebuff: {
        stat: "defense", stages: 0,
        chance: 0
    },
    targetDebuffs: [],
    healRatio: 0,
    drainRatio: 0,
    recoilRatio: 0,
    minHits: 1,
    maxHits: 1,
    criticalStage: 0,
    statusEffect: {
        status: "poison",
        chance: 0,
        target: "enemy"
    }
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toSlug(value: string): string {
    return value
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
}

function readStr(val: unknown): string {
    if (typeof val === "string") {
        return val.trim().toLowerCase();
    }
    if (isRecord(val)) {
        if (typeof val.name === "string" && val.name.trim().length > 0) {
            return val.name.trim().toLowerCase();
        }
        if ("type" in val) {
            return readStr(val.type);
        }
    }
    return "";
}

function hasOwnPropertyKey(record: Record<string, unknown>, key: string): boolean {
    return Object.prototype.hasOwnProperty.call(record, key);
}

function pickFromObjects(
    raw: Record<string, unknown>,
    nested: Record<string, unknown>,
    keys: readonly string[]
): unknown {
    for (let i = 0; i < keys.length; i += 1) {
        const key = keys[i];
        if (hasOwnPropertyKey(nested, key)) {
            return nested[key];
        }
        if (hasOwnPropertyKey(raw, key)) {
            return raw[key];
        }
    }
    return "";
}

function resolveMoveType(
    raw: Record<string, unknown>,
    nested: Record<string, unknown>
): string {
    const getters = ["getType", "getMoveType", "getElementType"] as const;
    const sources = [nested, raw];

    for (let g = 0; g < getters.length; g += 1) {
        const fnName = getters[g];
        for (let s = 0; s < sources.length; s += 1) {
            const obj = sources[s];
            const candidate = obj[fnName];
            if (typeof candidate === "function") {
                const resolved = readStr((candidate as () => unknown)());
                if (resolved.length > 0) {
                    return resolved;
                }
            }
        }
    }

    const picked = readStr(
        pickFromObjects(raw, nested, ["type", "moveType", "elementType", "tipo"])
    );
    return picked.length > 0 ? picked : "normal";
}

function resolveTerrainEffect(
    raw: Record<string, unknown>,
    nested: Record<string, unknown>,
    slug: string,
    description: string
): string {
    const explicit = readStr(
        pickFromObjects(raw, nested, ["terrainEffect", "terrain"])
    );
    if (explicit.length > 0) {
        return explicit;
    }

    const mappedTerrain = TERRAIN_BY_SLUG[slug];
    if (typeof mappedTerrain === "string" && mappedTerrain.length > 0) {
        return mappedTerrain;
    }

    const matchesKeyword =
        slug.includes("terrain") ||
        slug.includes("quake") ||
        /terrain|terreno|campo|arena/i.test(description);

    return matchesKeyword ? "Altera / Interage com o Terreno" : "";
}

function readFiniteNumberOrFallback(value: unknown, fallback: number): number {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function readPriorityForSlug(slug: string): number {
    const mapped = PRIORITY_BY_SLUG[slug];
    return typeof mapped === "number" && Number.isFinite(mapped) ? mapped : 0;
}

export function extractAvailableMoves(
    pokemon: SelectablePokemon
): PokemonMoveOption[] {
    const anyPoke = pokemon as unknown as Record<string, unknown>;
    let rawMoves: unknown[] = [];

    if (Array.isArray(anyPoke.moves)) {
        rawMoves = anyPoke.moves;
    } else if (typeof anyPoke.getMoves === "function") {
        const called = (anyPoke.getMoves as () => unknown)();
        if (Array.isArray(called)) {
            rawMoves = called;
        }
    }

    const options: PokemonMoveOption[] = [];

    for (let idx = 0; idx < rawMoves.length; idx += 1) {
        const moveItem = rawMoves[idx];

        if (typeof moveItem === "string") {
            const cleanName = moveItem.trim();
            const displayName = cleanName.length > 0 ? cleanName : `Golpe ${idx + 1}`;
            const slug = toSlug(displayName);
            options.push({
                ...EMPTY_MOVE_EFFECT_FIELDS,
                id: `${displayName}-${idx}`,
                name: displayName,
                type: "normal",
                power: 0,
                accuracy: 100,
                category: "physical",
                priority: readPriorityForSlug(slug),
                terrainEffect: resolveTerrainEffect({}, {}, slug, ""),
                description: "",
            });
            continue;
        }

        const raw = isRecord(moveItem) ? moveItem : {};
        const nested = isRecord(raw.move) ? raw.move : raw;

        const rawNameCandidate =
            typeof nested.name === "string" && nested.name.trim().length > 0
                ? nested.name.trim()
                : typeof raw.name === "string" && raw.name.trim().length > 0
                  ? raw.name.trim()
                  : `Golpe ${idx + 1}`;

        const idCandidate =
            typeof nested.id === "string" || typeof nested.id === "number"
                ? String(nested.id).trim()
                : typeof raw.id === "string" || typeof raw.id === "number"
                  ? String(raw.id).trim()
                  : "";
        const resolvedId =
            idCandidate.length > 0 ? idCandidate : `${rawNameCandidate}-${idx}`;

        const slug = toSlug(idCandidate.length > 0 ? idCandidate : rawNameCandidate);
        const rawPower = pickFromObjects(raw, nested, ["power", "basePower"]);
        const rawAcc = pickFromObjects(raw, nested, ["accuracy"]);
        const rawPrio = pickFromObjects(raw, nested, ["priority"]);
        const descVal = pickFromObjects(raw, nested, [
            "description",
            "effect",
            "flavorText",
        ]);
        const description = typeof descVal === "string" ? descVal.trim() : "";

        const rawCategory = readStr(
            pickFromObjects(raw, nested, ["category", "damage_class", "damageClass"])
        );
        const category = rawCategory.length > 0 ? rawCategory : "physical";

        const priority =
            typeof rawPrio === "number" && Number.isFinite(rawPrio)
                ? rawPrio
                : readPriorityForSlug(slug);

        options.push({
            ...EMPTY_MOVE_EFFECT_FIELDS,
            id: resolvedId,
            name: rawNameCandidate,
            type: resolveMoveType(raw, nested),
            power: readFiniteNumberOrFallback(rawPower, 0),
            accuracy: readFiniteNumberOrFallback(rawAcc, 100),
            category,
            priority,
            terrainEffect: resolveTerrainEffect(raw, nested, slug, description),
            description,
        });
    }

    return options;
}

function readTypeLabel(entry: unknown): string {
    if (typeof entry === "string") {
        return entry.trim();
    }
    if (!isRecord(entry)) {
        return "";
    }

    if (typeof entry.name === "string") {
        return entry.name.trim();
    }

    if (isRecord(entry.type) && typeof entry.type.name === "string") {
        return entry.type.name.trim();
    }

    return "";
}

function collectStatsFromSource(
    source: Record<string, unknown>,
    out: PokemonStatBarItem[]
): void {
    const keys = Object.keys(source);
    for (let i = 0; i < keys.length; i += 1) {
        const key = keys[i];
        const val = source[key];

        if (typeof val === "number" && Number.isFinite(val)) {
            out.push({ label: key, value: val });
            continue;
        }

        if (!isRecord(val)) {
            continue;
        }

        const baseCandidate = hasOwnPropertyKey(val, "base_stat")
            ? val.base_stat
            : hasOwnPropertyKey(val, "value")
              ? val.value
              : hasOwnPropertyKey(val, "baseStat")
                ? val.baseStat
                : 0;

        let label = key;
        if (isRecord(val.stat) && typeof val.stat.name === "string") {
            const statName = val.stat.name.trim();
            if (statName.length > 0) {
                label = statName;
            }
        }

        if (typeof baseCandidate === "number" && Number.isFinite(baseCandidate)) {
            out.push({ label, value: baseCandidate });
        }
    }
}

export function extractSummary(pokemon: SelectablePokemon): {
    types: string[];
    stats: PokemonStatBarItem[];
} {
    const anyPoke = pokemon as unknown as Record<string, unknown>;
    const types: string[] = [];

    if (Array.isArray(anyPoke.types)) {
        for (let i = 0; i < anyPoke.types.length; i += 1) {
            const label = readTypeLabel(anyPoke.types[i]);
            if (label.length > 0) {
                types.push(label);
            }
        }
    }

    const stats: PokemonStatBarItem[] = [];
    let statsRecord: Record<string, unknown> | null = null;

    if (isRecord(anyPoke.stats)) {
        statsRecord = anyPoke.stats;
    } else if (typeof anyPoke.getStats === "function") {
        const fetchedStats = (anyPoke.getStats as () => unknown)();
        if (isRecord(fetchedStats)) {
            statsRecord = fetchedStats;
        }
    }

    if (statsRecord !== null) {
        collectStatsFromSource(statsRecord, stats);
    }

    return { types, stats };
}