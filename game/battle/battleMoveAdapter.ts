import type { BattleMove, MoveCategory, PokemonType } from "./BattleRules";
import type { PokemonMoveSummary } from "@/game/pokemon/Pokemon";
import {
    EMPTY_KNOWN_MOVE,
    KNOWN_MOVE_STATS,
    type KnownMoveConfig,
} from "./Moves/Moves";
import { getMoveInfo } from "@/data/pokeapi/data";
import { extractBattleMoveMetadata } from "./moveMetadata";

const pokeApiMoveCache = new Map<string, KnownMoveConfig>();

const VALID_POKEMON_TYPES: readonly PokemonType[] = [
    "normal",
    "fire",
    "water",
    "grass",
    "electric",
    "ice",
    "fighting",
    "poison",
    "ground",
    "flying",
    "psychic",
    "bug",
    "rock",
    "ghost",
    "dragon",
    "dark",
    "steel",
    "fairy",
    "stellar",
];

const FALLBACK_BATTLE_MOVE: BattleMove = {
    id: "tackle-fallback",
    name: "Tackle",
    type: "normal",
    category: "physical",
    power: 40,
    accuracy: 100,
    description: "Investida física direta contra o oponente.",
    priority: 0,
    target: "enemy",
    pp: 35,
    maxPp: 35,
    selfBoost: {
        stat: "defense",
        stages: 0,
    },
    selfBoosts: [],
    targetDebuff: {
        stat: "defense",
        stages: 0,
        chance: 0,
    },
    targetDebuffs: [],
    statusEffect: {
        status: "sleep",
        chance: 0,
        target: "enemy",
    },
    healRatio: 0,
    drainRatio: 0,
    recoilRatio: 0,
    minHits: 1,
    maxHits: 1,
    criticalStage: 0,
    disabled: false,
};

const FALLBACK_MOVES: BattleMove[] = [FALLBACK_BATTLE_MOVE];

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOwn(record: Record<string, unknown>, key: string): boolean {
    return Object.prototype.hasOwnProperty.call(record, key);
}

function readMetadataValue(metadata: unknown, key: string): unknown {
    if (!isRecord(metadata) || !hasOwn(metadata, key)) {
        return {};
    }
    return metadata[key];
}

function hasKnownMove(slug: string): boolean {
    return hasOwn(KNOWN_MOVE_STATS as unknown as Record<string, unknown>, slug);
}

function readKnownMove(slug: string): KnownMoveConfig {
    if (!hasKnownMove(slug)) {
        return EMPTY_KNOWN_MOVE;
    }
    const record = KNOWN_MOVE_STATS as unknown as Record<string, unknown>;
    const candidate = record[slug];
    return isRecord(candidate) ? (candidate as unknown as KnownMoveConfig) : EMPTY_KNOWN_MOVE;
}

function formatMoveLabel(slug: string): string {
    const clean = slug.trim();
    if (clean.length === 0) {
        return FALLBACK_BATTLE_MOVE.name;
    }

    const parts = clean.split("-");
    const formattedParts: string[] = [];

    for (let i = 0; i < parts.length; i += 1) {
        const part = parts[i].trim();
        if (part.length > 0) {
            formattedParts.push(
                part.charAt(0).toUpperCase() + part.slice(1)
            );
        }
    }

    return formattedParts.length > 0
        ? formattedParts.join(" ")
        : FALLBACK_BATTLE_MOVE.name;
}

function mapDamageClass(damageClass: string): MoveCategory {
    const normalized = damageClass.trim().toLowerCase();
    if (normalized === "special") return "special";
    if (normalized === "status") return "status";
    return "physical";
}

function isValidPokemonType(value: string): value is PokemonType {
    for (let i = 0; i < VALID_POKEMON_TYPES.length; i += 1) {
        if (VALID_POKEMON_TYPES[i] === value) {
            return true;
        }
    }
    return false;
}

function normalizePokemonType(rawType: string): PokemonType {
    const normalized = rawType.trim().toLowerCase();
    return isValidPokemonType(normalized) ? normalized : "normal";
}

function extractMoveDescription(data: unknown): string {
    if (!isRecord(data) || !Array.isArray(data.flavor_text_entries)) {
        return "Golpe obtido diretamente da PokéAPI.";
    }

    let fallbackEn = "";

    for (let i = 0; i < data.flavor_text_entries.length; i += 1) {
        const entry = data.flavor_text_entries[i];
        if (!isRecord(entry)) continue;

        const langName =
            isRecord(entry.language) && typeof entry.language.name === "string"
                ? entry.language.name.trim()
                : "";
        const flavorText =
            typeof entry.flavor_text === "string"
                ? entry.flavor_text.replace(/[\n\f\r]+/g, " ").trim()
                : "";

        if (flavorText.length === 0) continue;

        if (langName === "pt" || langName === "pt-BR") {
            return flavorText;
        }
        if (
            (langName === "en" || langName === "en-US") &&
            fallbackEn.length === 0
        ) {
            fallbackEn = flavorText;
        }
    }

    return fallbackEn.length > 0
        ? fallbackEn
        : "Golpe obtido diretamente da PokéAPI.";
}

function readNestedName(record: Record<string, unknown>, key: string): string {
    if (!hasOwn(record, key)) {
        return "";
    }
    const nested = record[key];
    if (!isRecord(nested) || typeof nested.name !== "string") {
        return "";
    }
    return nested.name.trim();
}

function readFiniteNumber(
    record: Record<string, unknown>,
    key: string,
    fallback: number
): number {
    if (!hasOwn(record, key)) {
        return fallback;
    }
    const val = record[key];
    return typeof val === "number" && Number.isFinite(val) ? val : fallback;
}

function formatCaughtError(error: unknown): string {
    if (error instanceof Error && error.message.trim().length > 0) {
        return error.message.trim();
    }
    if (
        isRecord(error) &&
        typeof error.message === "string" &&
        error.message.trim().length > 0
    ) {
        return error.message.trim();
    }
    return String(error);
}

function readStatChangeFromList(
    rawList: unknown,
    fallback: { stat: BattleMove["selfBoost"]["stat"]; stages: number; chance: number }
): { stat: BattleMove["selfBoost"]["stat"]; stages: number; chance: number } {
    if (!Array.isArray(rawList) || rawList.length === 0) {
        return {
            stat: fallback.stat,
            stages: fallback.stages,
            chance: fallback.chance,
        };
    }

    const first = rawList[0];
    if (!isRecord(first)) {
        return {
            stat: fallback.stat,
            stages: fallback.stages,
            chance: fallback.chance,
        };
    }

    const statValue =
        typeof first.stat === "string" && first.stat.trim().length > 0
            ? (first.stat.trim() as BattleMove["selfBoost"]["stat"])
            : fallback.stat;
    const stagesValue = readFiniteNumber(first, "stages", fallback.stages);
    const chanceValue = readFiniteNumber(first, "chance", fallback.chance);

    return {
        stat: statValue,
        stages: stagesValue,
        chance: chanceValue,
    };
}

export async function resolveMoveConfig(
    move: PokemonMoveSummary
): Promise<KnownMoveConfig> {
    const slug = move.name.trim().toLowerCase().replace(/\s+/g, "-");
    const foundKnown = hasKnownMove(slug);
    const knownConfig = readKnownMove(slug);

    const cached = pokeApiMoveCache.get(slug);
    if (typeof cached !== "undefined") {
        return cached;
    }

    try {
        const rawResponse: unknown = await getMoveInfo(slug);
        const dataRecord = isRecord(rawResponse) ? rawResponse : {};

        const apiDamageClass = readNestedName(dataRecord, "damage_class");
        const apiTypeName = readNestedName(dataRecord, "type");
        const category =
            apiDamageClass.length > 0
                ? mapDamageClass(apiDamageClass)
                : foundKnown
                  ? knownConfig.category
                  : "physical";

        const defaultPower = foundKnown ? knownConfig.power : 40;
        const apiPower = readFiniteNumber(dataRecord, "power", defaultPower);
        const defaultAccuracy = foundKnown ? knownConfig.accuracy : 100;
        const accuracy = readFiniteNumber(dataRecord, "accuracy", defaultAccuracy);

        const metadata = extractBattleMoveMetadata(dataRecord);
        const metadataRecord = isRecord(metadata)
            ? (metadata as unknown as Record<string, unknown>)
            : {};

        const description =
            foundKnown && knownConfig.description.trim().length > 0
                ? knownConfig.description
                : extractMoveDescription(dataRecord);

        const priority = readFiniteNumber(
            metadataRecord,
            "priority",
            knownConfig.priority
        );

        const protectsSelf = foundKnown ? knownConfig.protectsSelf : false;

        const rawSelfBoosts = readMetadataValue(metadataRecord, "selfBoosts");
        const parsedSelfBoost = readStatChangeFromList(rawSelfBoosts, {
            stat: knownConfig.selfBoost.stat,
            stages: knownConfig.selfBoost.stages,
            chance: 100,
        });
        const selfBoost =
            foundKnown && knownConfig.selfBoost.stages !== 0
                ? {
                      stat: knownConfig.selfBoost.stat,
                      stages: knownConfig.selfBoost.stages,
                  }
                : {
                      stat: parsedSelfBoost.stat,
                      stages: parsedSelfBoost.stages,
                  };

        const rawTargetDebuffs = readMetadataValue(
            metadataRecord,
            "targetDebuffs"
        );
        const parsedTargetDebuff = readStatChangeFromList(rawTargetDebuffs, {
            stat: knownConfig.targetDebuff.stat,
            stages: knownConfig.targetDebuff.stages,
            chance: 0,
        });
        const targetDebuff =
            foundKnown && knownConfig.targetDebuff.stages !== 0
                ? {
                      stat: knownConfig.targetDebuff.stat,
                      stages: knownConfig.targetDebuff.stages,
                  }
                : {
                      stat: parsedTargetDebuff.stat,
                      stages: parsedTargetDebuff.stages,
                  };

        const rawStatusEffect = readMetadataValue(
            metadataRecord,
            "statusEffect"
        );
        const statusEffect =
            isRecord(rawStatusEffect) &&
            readFiniteNumber(rawStatusEffect, "chance", 0) > 0
                ? (rawStatusEffect as unknown as KnownMoveConfig["statusEffect"])
                : knownConfig.statusEffect;

        const rawHealRatio = readFiniteNumber(
            metadataRecord,
            "healRatio",
            knownConfig.healRatio
        );
        const healRatio = rawHealRatio > 0 ? rawHealRatio : knownConfig.healRatio;

        const config: KnownMoveConfig = {
            type:
                apiTypeName.length > 0
                    ? normalizePokemonType(apiTypeName)
                    : knownConfig.type,
            category,
            power: category === "status" ? 0 : apiPower,
            accuracy,
            description,
            priority,
            protectsSelf,
            selfBoost,
            targetDebuff,
            statusEffect,
            healRatio,
        };

        pokeApiMoveCache.set(slug, config);
        return config;
    } catch (error) {
        if (foundKnown) {
            console.warn(
                `Não foi possível carregar os dados de ${move.name}; usando dados locais.`,
                error
            );
            pokeApiMoveCache.set(slug, knownConfig);
            return knownConfig;
        }
        throw new Error(
            `Não foi possível carregar os dados do golpe "${move.name}": ${formatCaughtError(error)}`
        );
    }
}

export async function adaptMoves(moves: PokemonMoveSummary[]): Promise<BattleMove[]> {
    if (!Array.isArray(moves) || moves.length === 0) {
        return FALLBACK_MOVES;
    }

    const limit = Math.min(moves.length, 4);
    const adaptedMoves: BattleMove[] = [];

    for (let index = 0; index < limit; index += 1) {
        const move = moves[index];
        const slug = move.name.trim().toLowerCase().replace(/\s+/g, "-");
        const config = await resolveMoveConfig(move);

        let metadataRecord: Record<string, unknown> = {};
        try {
            const rawInfo: unknown = await getMoveInfo(slug);
            if (isRecord(rawInfo)) {
                const extracted = extractBattleMoveMetadata(rawInfo);
                if (isRecord(extracted)) {
                    metadataRecord = extracted as unknown as Record<
                        string,
                        unknown
                    >;
                }
            }
        } catch {
            metadataRecord = {};
        }

        const rawTarget = readMetadataValue(metadataRecord, "target");
        const targetValue =
            typeof rawTarget === "string" && rawTarget.trim().length > 0
                ? rawTarget.trim()
                : FALLBACK_BATTLE_MOVE.target;

        const rawSelfBoosts = readMetadataValue(metadataRecord, "selfBoosts");
        const selfBoostsValue = Array.isArray(rawSelfBoosts)
            ? (rawSelfBoosts as BattleMove["selfBoosts"])
            : FALLBACK_BATTLE_MOVE.selfBoosts;

        const rawTargetDebuffs = readMetadataValue(
            metadataRecord,
            "targetDebuffs"
        );
        const targetDebuffsValue = Array.isArray(rawTargetDebuffs)
            ? (rawTargetDebuffs as BattleMove["targetDebuffs"])
            : FALLBACK_BATTLE_MOVE.targetDebuffs;

        const parsedDebuff = readStatChangeFromList(rawTargetDebuffs, {
            stat: config.targetDebuff.stat,
            stages: config.targetDebuff.stages,
            chance: config.targetDebuff.stages !== 0 ? 100 : 0,
        });

        const drainRatioValue = readFiniteNumber(
            metadataRecord,
            "drainRatio",
            FALLBACK_BATTLE_MOVE.drainRatio
        );
        const recoilRatioValue = readFiniteNumber(
            metadataRecord,
            "recoilRatio",
            FALLBACK_BATTLE_MOVE.recoilRatio
        );
        const minHitsValue = readFiniteNumber(
            metadataRecord,
            "minHits",
            FALLBACK_BATTLE_MOVE.minHits
        );
        const maxHitsValue = readFiniteNumber(
            metadataRecord,
            "maxHits",
            FALLBACK_BATTLE_MOVE.maxHits
        );
        const criticalStageValue = readFiniteNumber(
            metadataRecord,
            "criticalStage",
            FALLBACK_BATTLE_MOVE.criticalStage
        );

        adaptedMoves.push({
            id: `${move.name}-${index}`,
            name: formatMoveLabel(move.name),
            type: config.type,
            category: config.category,
            power: config.power,
            accuracy: config.accuracy,
            description: config.description,
            priority: config.priority,
            target: targetValue,
            pp: FALLBACK_BATTLE_MOVE.pp,
            maxPp: FALLBACK_BATTLE_MOVE.maxPp,
            selfBoost: {
                stat: config.selfBoost.stat,
                stages: config.selfBoost.stages,
            },
            selfBoosts: selfBoostsValue,
            targetDebuff: {
                stat: config.targetDebuff.stat,
                stages: config.targetDebuff.stages,
                chance: parsedDebuff.chance,
            },
            targetDebuffs: targetDebuffsValue,
            statusEffect: config.statusEffect,
            healRatio: config.healRatio,
            drainRatio: drainRatioValue,
            recoilRatio: recoilRatioValue,
            minHits: minHitsValue,
            maxHits: maxHitsValue,
            criticalStage: criticalStageValue,
            disabled: false,
        });
    }

    return adaptedMoves.length > 0 ? adaptedMoves : FALLBACK_MOVES;
}