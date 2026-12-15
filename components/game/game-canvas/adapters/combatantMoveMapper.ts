import { getBattleMoveForGeneration } from "@/game/battle/simulator/pokemonShowdownDex";
import type { toBattleCombatant } from "@/game/battle/BattleAdapter";
import {
    EMPTY_KNOWN_MOVE,
    KNOWN_MOVE_STATS,
    type KnownMoveConfig,
} from "@/game/battle/Moves/Moves";
import type { PokemonMoveOption } from "../../team-builder/PokemonActionModal";
import type { BattleCombatant } from "@/game/scenes/BattleScene";

export type ConvertedCombatant = Awaited<ReturnType<typeof toBattleCombatant>>;
type BattleMoveItem = ConvertedCombatant["moves"][number];

const MAX_COMBATANT_MOVES = 4;

const EMPTY_BATTLE_MOVE: BattleMoveItem = {
    id: "tackle-fallback",
    name: "Tackle",
    type: "normal",
    category: "physical",
    power: 40,
    accuracy: 100,
    priority: 0,
    target: "selected-pokemon",
    pp: 35,
    maxPp: 35,
    selfBoost: {
        stat: "attack",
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
    description: "Golpe sem descrição disponível.",
    disabled: false,
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasKnownMoveKey(key: string): boolean {
    return Object.prototype.hasOwnProperty.call(KNOWN_MOVE_STATS, key);
}

export function toMoveSlug(value: string): string {
    return value
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
}

function toCanonicalMoveKey(value: string): string {
    return value
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "")
        .replace(/\d+$/, "");
}

function findKnownMoveConfig(
    chosen: PokemonMoveOption,
    canonicalKey: string,
    slug: string
): KnownMoveConfig {
    const candidates = [
        slug,
        canonicalKey,
        slug.replace(/-/g, ""),
        toMoveSlug(chosen.name),
        toCanonicalMoveKey(chosen.name),
    ];

    for (let i = 0; i < candidates.length; i += 1) {
        const key = candidates[i];
        if (key.length > 0 && hasKnownMoveKey(key)) {
            return KNOWN_MOVE_STATS[key];
        }
    }

    return EMPTY_KNOWN_MOVE;
}

function toConcreteNumber(rawValue: unknown, fallback: number): number {
    if (typeof rawValue !== "number" || !Number.isFinite(rawValue)) {
        return fallback;
    }
    return rawValue;
}

function toConcreteString(rawValue: unknown, fallback: string): string {
    if (typeof rawValue !== "string") {
        return fallback;
    }
    const trimmed = rawValue.trim();
    return trimmed.length > 0 ? trimmed : fallback;
}

function resolveMovePower(
    category: BattleMoveItem["category"],
    chosenPower: number,
    knownPower: number
): number {
    if (category === "status") return 0;
    if (chosenPower > 0) return chosenPower;
    if (knownPower > 0) return knownPower;
    return 40;
}

function resolveAccuracy(chosenAccuracy: number, knownAccuracy: number): number {
    if (chosenAccuracy > 0) return chosenAccuracy;
    if (knownAccuracy > 0) return knownAccuracy;
    return 100;
}

function resolvePriority(chosenPriority: number, knownPriority: number): number {
    if (chosenPriority !== 0) return chosenPriority;
    return knownPriority;
}

function resolveOptionalNumber(
    chosenValue: unknown,
    knownValue: unknown,
    fallback: number
): number {
    if (typeof chosenValue === "number" && Number.isFinite(chosenValue)) {
        return chosenValue;
    }
    if (typeof knownValue === "number" && Number.isFinite(knownValue)) {
        return knownValue;
    }
    return fallback;
}

function resolveSelfBoost(
    chosenBoost: unknown,
    knownBoost: BattleMoveItem["selfBoost"],
    existingBoost: BattleMoveItem["selfBoost"]
): BattleMoveItem["selfBoost"] {
    if (isRecord(chosenBoost)) {
        const stages = toConcreteNumber(chosenBoost.stages, 0);
        if (stages !== 0) {
            return {
                stat: toConcreteString(
                    chosenBoost.stat,
                    knownBoost.stat
                ) as BattleMoveItem["selfBoost"]["stat"],
                stages,
            };
        }
    }

    if (knownBoost.stages !== 0) {
        return {
            stat: knownBoost.stat,
            stages: knownBoost.stages,
        };
    }

    if (isRecord(chosenBoost)) {
        return {
            stat: toConcreteString(
                chosenBoost.stat,
                existingBoost.stat
            ) as BattleMoveItem["selfBoost"]["stat"],
            stages: toConcreteNumber(chosenBoost.stages, existingBoost.stages),
        };
    }

    return {
        stat: existingBoost.stat,
        stages: existingBoost.stages,
    };
}

function resolveTargetDebuff(
    chosenDebuff: unknown,
    knownDebuff: KnownMoveConfig["targetDebuff"],
    existingDebuff: BattleMoveItem["targetDebuff"]
): BattleMoveItem["targetDebuff"] {
    if (isRecord(chosenDebuff)) {
        const stages = toConcreteNumber(chosenDebuff.stages, 0);
        if (stages !== 0) {
            return {
                stat: toConcreteString(
                    chosenDebuff.stat,
                    knownDebuff.stat
                ) as BattleMoveItem["targetDebuff"]["stat"],
                stages,
                chance: toConcreteNumber(chosenDebuff.chance, 100),
            };
        }
    }

    if (knownDebuff.stages !== 0) {
        return {
            stat: knownDebuff.stat,
            stages: knownDebuff.stages,
            chance: 100,
        };
    }

    if (isRecord(chosenDebuff)) {
        return {
            stat: toConcreteString(
                chosenDebuff.stat,
                existingDebuff.stat
            ) as BattleMoveItem["targetDebuff"]["stat"],
            stages: toConcreteNumber(chosenDebuff.stages, existingDebuff.stages),
            chance: toConcreteNumber(chosenDebuff.chance, existingDebuff.chance),
        };
    }

    return {
        stat: existingDebuff.stat,
        stages: existingDebuff.stages,
        chance: existingDebuff.chance,
    };
}

function resolveStatusEffect(
    chosenStatus: unknown,
    knownStatus: KnownMoveConfig["statusEffect"],
    existingStatus: BattleMoveItem["statusEffect"]
): BattleMoveItem["statusEffect"] {
    if (isRecord(chosenStatus)) {
        const chance = toConcreteNumber(chosenStatus.chance, 0);
        if (chance > 0) {
            return {
                status: toConcreteString(
                    chosenStatus.status,
                    knownStatus.status
                ) as BattleMoveItem["statusEffect"]["status"],
                chance,
                target:
                    chosenStatus.target === "self" ? "self" : "enemy",
            };
        }
    }

    if (knownStatus.chance > 0) {
        return {
            status: knownStatus.status,
            chance: knownStatus.chance,
            target: knownStatus.target === "self" ? "self" : "enemy",
        };
    }

    if (isRecord(chosenStatus)) {
        return {
            status: toConcreteString(
                chosenStatus.status,
                existingStatus.status
            ) as BattleMoveItem["statusEffect"]["status"],
            chance: toConcreteNumber(chosenStatus.chance, existingStatus.chance),
            target:
                chosenStatus.target === "self"
                    ? "self"
                    : existingStatus.target === "self"
                      ? "self"
                      : "enemy",
        };
    }

    return {
        status: existingStatus.status,
        chance: existingStatus.chance,
        target: existingStatus.target === "self" ? "self" : "enemy",
    };
}

function buildMappedMove(
    chosen: PokemonMoveOption,
    chosenSlug: string,
    knownConfig: KnownMoveConfig,
    existingMatch: BattleMoveItem
): BattleMoveItem {
    const rawCategory = toConcreteString(
        chosen.category,
        toConcreteString(knownConfig.category, existingMatch.category)
    );
    const category = (
        rawCategory.length > 0 ? rawCategory : "physical"
    ) as BattleMoveItem["category"];

    const rawType = toConcreteString(
        chosen.type,
        toConcreteString(knownConfig.type, existingMatch.type)
    );
    const type = (
        rawType.length > 0 ? rawType : "normal"
    ) as BattleMoveItem["type"];

    const chosenPower = toConcreteNumber(chosen.power, 0);
    const knownPower = toConcreteNumber(knownConfig.power, 0);
    const chosenAccuracy = toConcreteNumber(chosen.accuracy, 0);
    const knownAccuracy = toConcreteNumber(knownConfig.accuracy, 0);
    const chosenPriority = toConcreteNumber(chosen.priority, 0);
    const knownPriority = toConcreteNumber(knownConfig.priority, 0);

    const power = resolveMovePower(category, chosenPower, knownPower);
    const accuracy = resolveAccuracy(chosenAccuracy, knownAccuracy);
    const priority = resolvePriority(chosenPriority, knownPriority);

    const description = toConcreteString(
        knownConfig.description,
        toConcreteString(
            chosen.description,
            toConcreteString(
                existingMatch.description,
                "Golpe sem descrição disponível."
            )
        )
    );

    const healRatio = resolveOptionalNumber(
        chosen.healRatio,
        knownConfig.healRatio,
        0
    );
    const drainRatio = resolveOptionalNumber(
        chosen.drainRatio,
        0,
        toConcreteNumber(existingMatch.drainRatio, 0)
    );
    const recoilRatio = resolveOptionalNumber(
        chosen.recoilRatio,
        0,
        toConcreteNumber(existingMatch.recoilRatio, 0)
    );
    const minHits = resolveOptionalNumber(
        chosen.minHits,
        1,
        toConcreteNumber(existingMatch.minHits, 1)
    );
    const maxHits = resolveOptionalNumber(
        chosen.maxHits,
        minHits,
        toConcreteNumber(existingMatch.maxHits, minHits)
    );
    const criticalStage = resolveOptionalNumber(
        chosen.criticalStage,
        0,
        toConcreteNumber(existingMatch.criticalStage, 0)
    );

    const resolvedId = toConcreteString(
        chosen.id,
        toConcreteString(chosenSlug, EMPTY_BATTLE_MOVE.id)
    );
    const resolvedName = toConcreteString(
        chosen.name,
        toConcreteString(existingMatch.name, resolvedId)
    );
    const resolvedTarget = toConcreteString(
        chosen.target,
        toConcreteString(existingMatch.target, "selected-pokemon")
    );

    const selfBoosts = Array.isArray(chosen.selfBoosts)
        ? chosen.selfBoosts
        : existingMatch.selfBoosts;
    const targetDebuffs = Array.isArray(chosen.targetDebuffs)
        ? chosen.targetDebuffs
        : existingMatch.targetDebuffs;

    return {
        ...existingMatch,
        id: resolvedId,
        name: resolvedName,
        type,
        category,
        power,
        accuracy,
        priority,
        target: resolvedTarget,
        pp: toConcreteNumber(existingMatch.pp, EMPTY_BATTLE_MOVE.pp),
        maxPp: toConcreteNumber(existingMatch.maxPp, EMPTY_BATTLE_MOVE.maxPp),
        selfBoost: resolveSelfBoost(
            chosen.selfBoost,
            knownConfig.selfBoost,
            existingMatch.selfBoost
        ),
        selfBoosts,
        targetDebuff: resolveTargetDebuff(
            chosen.targetDebuff,
            knownConfig.targetDebuff,
            existingMatch.targetDebuff
        ),
        targetDebuffs,
        statusEffect: resolveStatusEffect(
            chosen.statusEffect,
            knownConfig.statusEffect,
            existingMatch.statusEffect
        ),
        healRatio,
        drainRatio,
        recoilRatio,
        minHits,
        maxHits,
        criticalStage,
        description,
        disabled: existingMatch.disabled === true,
    };
}

function deduplicateMoves(
    moves: readonly BattleMoveItem[],
    limit: number
): BattleMoveItem[] {
    const seen = new Set<string>();
    const result: BattleMoveItem[] = [];

    for (let i = 0; i < moves.length; i += 1) {
        const move = moves[i];
        const key = toCanonicalMoveKey(
            toConcreteString(move.id, toConcreteString(move.name, ""))
        );
        if (key.length === 0 || seen.has(key)) continue;
        seen.add(key);
        result.push(move);
        if (result.length >= limit) break;
    }

    return result;
}

export function applyChosenMovesToCombatant(
    combatant: BattleCombatant,
    chosenMoves: PokemonMoveOption[]
): BattleCombatant {
    const safeMoves = Array.isArray(combatant.moves) ? combatant.moves : [];
    const fallbackExistingMove =
        safeMoves.length > 0 ? safeMoves[0] : EMPTY_BATTLE_MOVE;
    const existingByKey = new Map<string, BattleMoveItem>();

    for (let i = 0; i < safeMoves.length; i += 1) {
        const move = safeMoves[i];
        const key = toCanonicalMoveKey(
            toConcreteString(move.id, toConcreteString(move.name, ""))
        );
        if (key.length > 0 && !existingByKey.has(key)) {
            existingByKey.set(key, move);
        }
    }

    if (Array.isArray(chosenMoves) && chosenMoves.length > 0) {
        const mappedMoves: BattleMoveItem[] = [];

        for (let i = 0; i < chosenMoves.length; i += 1) {
            const chosen = chosenMoves[i];
            const rawIdentifier = toConcreteString(chosen.id, chosen.name);
            const canonicalKey = toCanonicalMoveKey(rawIdentifier);
            const slug = toMoveSlug(rawIdentifier);
            const knownConfig = findKnownMoveConfig(chosen, canonicalKey, slug);
            const matched = existingByKey.get(canonicalKey);
            const existingMatch =
                typeof matched !== "undefined" ? matched : fallbackExistingMove;

            mappedMoves.push(
                buildMappedMove(
                    {
                        ...chosen,
                        id: canonicalKey.length > 0 ? canonicalKey : chosen.id,
                    },
                    slug,
                    knownConfig,
                    existingMatch
                )
            );
        }

        const dedupedChosen = deduplicateMoves(mappedMoves, MAX_COMBATANT_MOVES);
        if (dedupedChosen.length > 0) {
            return {
                ...combatant,
                moves: dedupedChosen,
            };
        }
    }

    return {
        ...combatant,
        moves: [getBattleMoveForGeneration(9, {
            id: "struggle", move: "Struggle", pp: 1, maxpp: 1,
            target: "randomNormal", disabled: false,
        })],
    };
}