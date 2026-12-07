import { getMoveTypeTheme } from "@/game/battle/Moves/MoveStyles";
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

export interface MoveGroup {
    key: string;
    title: string;
    items: PokemonMoveOption[];
}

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

const EMPTY_MOVE_OPTION: PokemonMoveOption = {
    id: "",
    name: "",
    type: "normal",
    category: "status",
    power: 0,
    accuracy: 100,
    priority: 0,
    terrainEffect: "",
    description: "",
    target: "normal",
    selfBoost: { stat: "attack", stages: 0 },
    selfBoosts: [],
    targetDebuff: { stat: "attack", stages: 0, chance: 0 },
    targetDebuffs: [],
    statusEffect: {
        status: "poison",
        chance: 0,
        target: "enemy",
    },
    healRatio: 0,
    drainRatio: 0,
    recoilRatio: 0,
    minHits: 1,
    maxHits: 1,
    criticalStage: 0,
};

function toSlug(value: string): string {
    return value
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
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

function hasOwnField(obj: Record<string, unknown>, key: string): boolean {
    return Object.prototype.hasOwnProperty.call(obj, key) && typeof obj[key] !== "undefined";
}

function pickFromObjects(
    raw: Record<string, unknown>,
    nested: Record<string, unknown>,
    keys: string[]
): unknown {
    for (let i = 0; i < keys.length; i += 1) {
        const k = keys[i];
        if (hasOwnField(nested, k)) return nested[k];
        if (hasOwnField(raw, k)) return raw[k];
    }
    return "";
}

function resolveMoveType(
    raw: Record<string, unknown>,
    nested: Record<string, unknown>
): string {
    const fnNames = ["getType", "getMoveType", "getElementType"];
    const candidates = [nested, raw];

    for (let i = 0; i < fnNames.length; i += 1) {
        const fnName = fnNames[i];
        for (let j = 0; j < candidates.length; j += 1) {
            const obj = candidates[j];
            if (typeof obj[fnName] === "function") {
                try {
                    const fnResult = (obj[fnName] as () => unknown)();
                    const parsed = readStr(fnResult);
                    if (parsed.length > 0) return parsed;
                } catch {
                    // Ignora falha de leitura e segue o fallback concreto
                }
            }
        }
    }

    const picked = readStr(
        pickFromObjects(raw, nested, ["type", "moveType", "elementType", "tipo"])
    );
    return picked.length > 0 ? picked : "normal";
}

function resolvePriority(slug: string, rawPrio: unknown): number {
    if (typeof rawPrio === "number" && Number.isFinite(rawPrio)) {
        return rawPrio;
    }
    if (Object.prototype.hasOwnProperty.call(PRIORITY_BY_SLUG, slug)) {
        return PRIORITY_BY_SLUG[slug];
    }
    return 0;
}

function resolveTerrainEffect(slug: string, description: string, rawTerrain: unknown): string {
    const fromInput = readStr(rawTerrain);
    if (fromInput.length > 0) return fromInput;
    if (Object.prototype.hasOwnProperty.call(TERRAIN_BY_SLUG, slug)) {
        return TERRAIN_BY_SLUG[slug];
    }
    if (
        slug.includes("terrain") ||
        slug.includes("quake") ||
        /terrain|terreno|campo|arena/i.test(description)
    ) {
        return "Altera / Interage com o Terreno";
    }
    return "";
}

function readRawMoveList(pokemon: SelectablePokemon): unknown[] {
    const anyPoke = pokemon as unknown as Record<string, unknown>;
    if (Array.isArray(anyPoke.moves)) {
        return anyPoke.moves;
    }
    if (typeof anyPoke.getMoves === "function") {
        try {
            const res = (anyPoke.getMoves as () => unknown)();
            if (Array.isArray(res)) return res;
        } catch {
            return [];
        }
    }
    return [];
}

export function extractAvailableMoves(pokemon: SelectablePokemon): PokemonMoveOption[] {
    const rawMoves = readRawMoveList(pokemon);
    const result: PokemonMoveOption[] = [];

    for (let idx = 0; idx < rawMoves.length; idx += 1) {
        const entry = rawMoves[idx];

        if (typeof entry === "string") {
            const cleanName = entry.trim();
            if (cleanName.length === 0) continue;
            const slug = toSlug(cleanName);
            result.push({
                ...EMPTY_MOVE_OPTION,
                id: `${slug}-${idx}`,
                name: cleanName,
                type: "normal",
                priority: resolvePriority(slug, 0),
                terrainEffect: resolveTerrainEffect(slug, "", ""),
            });
            continue;
        }

        const raw = isRecord(entry) ? entry : {};
        const nested = isRecord(raw.move) ? raw.move : raw;

        const rawNameCandidate = pickFromObjects(raw, nested, ["name"]);
        const name =
            typeof rawNameCandidate === "string" && rawNameCandidate.trim().length > 0
                ? rawNameCandidate.trim()
                : `Golpe ${idx + 1}`;

        const rawIdCandidate = pickFromObjects(raw, nested, ["id"]);
        const idText =
            typeof rawIdCandidate === "string" && rawIdCandidate.trim().length > 0
                ? rawIdCandidate.trim()
                : name;

        const slug = toSlug(idText);
        const rawPower = pickFromObjects(raw, nested, ["power", "basePower"]);
        const rawAcc = pickFromObjects(raw, nested, ["accuracy"]);
        const rawPrio = pickFromObjects(raw, nested, ["priority"]);
        const descVal = pickFromObjects(raw, nested, [
            "description",
            "effect",
            "flavorText",
        ]);
        const description = typeof descVal === "string" ? descVal : "";
        const rawTerrain = pickFromObjects(raw, nested, ["terrainEffect", "terrain"]);
        const rawCategory = readStr(
            pickFromObjects(raw, nested, ["category", "damage_class", "damageClass"])
        );

        result.push({
            ...EMPTY_MOVE_OPTION,
            id: idText.length > 0 ? idText : `move-${idx}`,
            name,
            type: resolveMoveType(raw, nested),
            power: typeof rawPower === "number" && Number.isFinite(rawPower) ? rawPower : 0,
            accuracy: typeof rawAcc === "number" && Number.isFinite(rawAcc) ? rawAcc : 100,
            category: rawCategory.length > 0 ? rawCategory : "status",
            priority: resolvePriority(slug, rawPrio),
            terrainEffect: resolveTerrainEffect(slug, description, rawTerrain),
            description,
        });
    }

    return result;
}

export function extractSummary(pokemon: SelectablePokemon): {
    types: string[];
    stats: PokemonStatBarItem[];
} {
    const anyPoke = pokemon as unknown as Record<string, unknown>;
    const types: string[] = [];

    if (Array.isArray(anyPoke.types)) {
        for (let i = 0; i < anyPoke.types.length; i += 1) {
            const item = anyPoke.types[i];
            let label = "";

            if (typeof item === "string") {
                label = item.trim();
            } else if (isRecord(item)) {
                if (typeof item.name === "string") {
                    label = item.name.trim();
                } else if (isRecord(item.type) && typeof item.type.name === "string") {
                    label = item.type.name.trim();
                }
            }

            if (label.length > 0) {
                types.push(label);
            }
        }
    }

    const stats: PokemonStatBarItem[] = [];
    let statSource: Record<string, unknown> = {};

    if (isRecord(anyPoke.stats)) {
        statSource = anyPoke.stats;
    } else if (typeof anyPoke.getStats === "function") {
        try {
            const fnStats = (anyPoke.getStats as () => unknown)();
            if (isRecord(fnStats)) {
                statSource = fnStats;
            }
        } catch {
            statSource = {};
        }
    }

    for (const [key, val] of Object.entries(statSource)) {
        if (typeof val === "number" && Number.isFinite(val)) {
            stats.push({ label: key, value: val });
        } else if (isRecord(val)) {
            const baseCandidate = hasOwnField(val, "base_stat")
                ? val.base_stat
                : hasOwnField(val, "value")
                  ? val.value
                  : hasOwnField(val, "baseStat")
                    ? val.baseStat
                    : 0;

            let statName = key;
            if (isRecord(val.stat) && typeof val.stat.name === "string" && val.stat.name.trim().length > 0) {
                statName = val.stat.name.trim();
            }

            if (typeof baseCandidate === "number" && Number.isFinite(baseCandidate)) {
                stats.push({ label: statName, value: baseCandidate });
            }
        }
    }

    return { types, stats };
}

export function getCategoryStyle(category: string): { label: string; cls: string } {
    const clean = category.trim().toLowerCase();
    if (clean === "physical" || clean === "físico" || clean === "fisico") {
        return {
            label: "FÍSICO",
            cls: "border-orange-400/50 bg-orange-500/20 text-orange-200",
        };
    }
    if (clean === "special" || clean === "especial") {
        return {
            label: "ESPECIAL",
            cls: "border-purple-400/50 bg-purple-500/20 text-purple-200",
        };
    }
    if (clean === "status") {
        return {
            label: "STATUS",
            cls: "border-cyan-400/45 bg-cyan-500/15 text-cyan-200",
        };
    }
    const fallbackLabel = clean.length > 0 ? clean.toUpperCase() : "GOLPE";
    return {
        label: fallbackLabel,
        cls: "border-slate-500/50 bg-slate-700/60 text-slate-200",
    };
}

export function formatMeta(move: PokemonMoveOption): string {
    const parts: string[] = [];
    if (move.power > 0) parts.push(`Power: ${move.power}`);
    if (move.accuracy > 0) parts.push(`ACC ${move.accuracy}%`);
    if (move.priority !== 0) {
        parts.push(`PRIO ${move.priority > 0 ? `+${move.priority}` : move.priority}`);
    }
    return parts.length > 0 ? parts.join(" · ") : "Set ativo";
}

export function getMoveTheme(move: PokemonMoveOption) {
    const moveType = move.type.trim().length > 0 ? move.type.trim() : "normal";
    return getMoveTypeTheme(moveType);
}

export function buildGroups(moves: PokemonMoveOption[], mode: GroupByMode): MoveGroup[] {
    const groups: MoveGroup[] = [];

    function addToGroup(key: string, title: string, move: PokemonMoveOption): void {
        for (let i = 0; i < groups.length; i += 1) {
            if (groups[i].key === key) {
                groups[i].items.push(move);
                return;
            }
        }
        groups.push({ key, title, items: [move] });
    }

    for (let i = 0; i < moves.length; i += 1) {
        const move = moves[i];
        if (mode === "moveType") {
            const c = move.category.trim().toLowerCase();
            if (c === "physical" || c === "físico" || c === "fisico") {
                addToGroup("physical", "Physical (Físico)", move);
            } else if (c === "special" || c === "especial") {
                addToGroup("special", "Special (Especial)", move);
            } else if (c === "status") {
                addToGroup("status", "Status", move);
            } else {
                addToGroup("other", "Outras Categorias", move);
            }
        } else if (mode === "elementType") {
            const elem = move.type.trim().length > 0 ? move.type.trim().toLowerCase() : "normal";
            addToGroup(elem, `Elemento: ${elem.toUpperCase()}`, move);
        } else if (mode === "priority") {
            const p = move.priority;
            const title =
                p >= 2
                    ? `Prioridade Alta (+${p})`
                    : p === 1
                      ? "Prioridade Positiva (+1)"
                      : p < 0
                        ? `Prioridade Negativa (${p})`
                        : "Prioridade Normal (0)";
            addToGroup(`prio-${p}`, title, move);
        } else {
            const hasTerrain = move.terrainEffect.trim().length > 0;
            addToGroup(
                hasTerrain ? "terrain-yes" : "terrain-no",
                hasTerrain ? "Altera / Interage com Terreno" : "Sem Efeito de Terreno",
                move
            );
        }
    }

    if (mode === "priority") {
        for (let i = 0; i < groups.length; i += 1) {
            for (let j = i + 1; j < groups.length; j += 1) {
                const prioA = Number(groups[i].key.replace("prio-", ""));
                const prioB = Number(groups[j].key.replace("prio-", ""));
                if (prioB > prioA) {
                    const temp = groups[i];
                    groups[i] = groups[j];
                    groups[j] = temp;
                }
            }
        }
    }

    return groups;
}