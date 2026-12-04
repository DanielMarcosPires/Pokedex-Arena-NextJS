import type { BattleCombatant } from "../scenes/BattleScene";
import {
    createInitialStatStages,
    EMPTY_BATTLE_STAT_VALUES,
    type BattleStatValues,
    type ConcreteStatBoostMap,
} from "./BattleStats";
import { adaptMoves } from "./battleMoveAdapter";
import { getStatValue, resolveCombatantSpriteUrl } from "./combatantSpriteAndStats";

interface RawAbilityEntry {
    ability?: { name?: string };
    name?: string;
}

interface RawTypeEntry {
    type?: { name?: string };
    name?: string;
}

interface RawCombatantInput {
    id: unknown;
    name: unknown;
    species: { name?: unknown } | unknown;
    level: unknown;
    abilities: Array<RawAbilityEntry>;
    item: unknown;
    nature: unknown;
    evs: BattleStatValues;
    ivs: BattleStatValues;
    types: Array<string | RawTypeEntry>;
    moves: Parameters<typeof adaptMoves>[0];
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readNonEmptyString(value: unknown): string {
    if (typeof value === "string") {
        return value.trim();
    }
    return "";
}

function readFiniteNumber(record: Record<string, unknown>, key: string): number {
    const raw = record[key];
    return typeof raw === "number" && Number.isFinite(raw) ? raw : 0;
}

function normalizeBattleStatValues(rawSpread: unknown): BattleStatValues {
    if (!isRecord(rawSpread)) {
        return { ...EMPTY_BATTLE_STAT_VALUES };
    }

    return {
        hp: readFiniteNumber(rawSpread, "hp"),
        atk: readFiniteNumber(rawSpread, "atk"),
        def: readFiniteNumber(rawSpread, "def"),
        spa: readFiniteNumber(rawSpread, "spa"),
        spd: readFiniteNumber(rawSpread, "spd"),
        spe: readFiniteNumber(rawSpread, "spe"),
    };
}

function normalizeTypes(rawTypes: unknown): string[] {
    if (!Array.isArray(rawTypes)) {
        return ["normal"];
    }

    const types: string[] = [];
    for (let i = 0; i < rawTypes.length; i += 1) {
        const entry = rawTypes[i];
        let resolved = "";

        if (typeof entry === "string") {
            resolved = entry.trim().toLowerCase();
        } else if (isRecord(entry)) {
            if (isRecord(entry.type) && typeof entry.type.name === "string") {
                resolved = entry.type.name.trim().toLowerCase();
            } else if (typeof entry.name === "string") {
                resolved = entry.name.trim().toLowerCase();
            }
        }

        if (resolved.length > 0) {
            types.push(resolved);
        }
    }

    return types.length > 0 ? types : ["normal"];
}

function normalizeAbilityName(rawAbilities: unknown): string {
    if (!Array.isArray(rawAbilities) || rawAbilities.length === 0) {
        return "";
    }

    const first = rawAbilities[0];
    if (!isRecord(first)) {
        return "";
    }

    if (isRecord(first.ability) && typeof first.ability.name === "string") {
        return first.ability.name.trim();
    }
    if (typeof first.name === "string") {
        return first.name.trim();
    }
    return "";
}

function normalizeSpeciesName(rawSpecies: unknown, fallback: string): string {
    if (isRecord(rawSpecies) && typeof rawSpecies.name === "string") {
        const trimmed = rawSpecies.name.trim();
        if (trimmed.length > 0) return trimmed;
    }
    const direct = readNonEmptyString(rawSpecies);
    if (direct.length > 0) return direct;
    return fallback;
}

function formatDisplayName(rawName: unknown, fallback: string): string {
    const clean = readNonEmptyString(rawName);
    if (clean.length === 0) return fallback;
    return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function resolveCombatantId(rawId: unknown, fallbackName: string): string | number {
    if (typeof rawId === "number" && Number.isFinite(rawId)) {
        return rawId;
    }
    if (typeof rawId === "string" && rawId.trim().length > 0) {
        return rawId.trim();
    }
    return fallbackName;
}

export async function toBattleCombatant(
    pokemon: unknown,
    side: "player" | "enemy"
): Promise<BattleCombatant> {
    const record = isRecord(pokemon) ? pokemon : {};
    const input = record as unknown as RawCombatantInput;

    const rawMoves = Array.isArray(input.moves)
        ? input.moves
        : ([] as unknown as Parameters<typeof adaptMoves>[0]);
    const moves = await adaptMoves(rawMoves);

    const types = normalizeTypes(input.types);
    const finalSpriteUrl = resolveCombatantSpriteUrl(pokemon, side);

    const maxHp = Math.max(20, getStatValue(pokemon, "hp", 60));
    const attack = Math.max(10, getStatValue(pokemon, "attack", 55));
    const defense = Math.max(10, getStatValue(pokemon, "defense", 50));
    const specialAttack = Math.max(10, getStatValue(pokemon, "special-attack", 55));
    const specialDefense = Math.max(10, getStatValue(pokemon, "special-defense", 50));
    const speed = Math.max(10, getStatValue(pokemon, "speed", 50));

    const baseStats: ConcreteStatBoostMap = {
        attack,
        defense,
        specialAttack,
        specialDefense,
        speed,
    };

    const fallbackName = side === "player" ? "Jogador" : "Inimigo";
    const formattedName = formatDisplayName(input.name, fallbackName);
    const rawNameClean = readNonEmptyString(input.name);
    const speciesFallback = rawNameClean.length > 0 ? rawNameClean : formattedName;
    const species = normalizeSpeciesName(input.species, speciesFallback);
    const ability = normalizeAbilityName(input.abilities);
    const item = readNonEmptyString(input.item);
    const rawNature = readNonEmptyString(input.nature);
    const nature = rawNature.length > 0 ? rawNature : "Serious";
    const level =
        typeof input.level === "number" && Number.isFinite(input.level) && input.level > 0
            ? input.level
            : 50;
    const id = resolveCombatantId(input.id, speciesFallback);

    return {
        id,
        name: formattedName,
        species,
        level,
        ability,
        item,
        nature,
        evs: normalizeBattleStatValues(input.evs),
        ivs: normalizeBattleStatValues(input.ivs),
        types,
        spriteUrl: finalSpriteUrl,
        maxHp,
        currentHp: maxHp,
        attack,
        defense,
        specialAttack,
        specialDefense,
        speed,
        moves,
        hp: maxHp,
        status: "none",
        sleepTurns: 0,
        toxicTurns: 0,
        baseStats,
        statStages: createInitialStatStages(),
    };
}