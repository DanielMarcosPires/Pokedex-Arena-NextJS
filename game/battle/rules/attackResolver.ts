import type { BattleMove } from "./../effectiveness/getTypeEffectiveness";
import type {
    AttackResult,
    BattleRuleCombatant,
    ResolveAttackOptions,
    StatBoostTarget,
    StatChangeEntry,
    StatusCondition,
} from "./types";
import { getTypeEffectiveness } from "./../effectiveness/getTypeEffectiveness";
import { applyStatChangesToCombatant } from "./statStages";
import { rollAccuracy, calculateDamage, rollCriticalHit } from "./combatCalculations";
import {
    getMoveStatusEffect,
    getMoveSelfStatChanges,
    getMoveEnemyStatChanges,
    normalizeMoveSlug,
} from "./moveInference";
import { applyStatusCondition } from "./statusConditions";
import { CRITICAL_HIT_MULTIPLIER, DRAIN_RATIOS } from "./moveData";

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readFiniteNumber(value: unknown, fallback: number): number {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function createEmptyAttackResult(
    hit: boolean,
    blockedByProtect: boolean,
    effectiveness: number
): AttackResult {
    return {
        hit,
        blockedByProtect,
        damage: 0,
        effectiveness,
        isCritical: false,
        criticalMultiplier: 1,
        boostedStat: "attack",
        boostedStats: [],
        debuffedStat: "attack",
        debuffedStats: [],
        statChangeMessages: [],
        healedAmount: 0,
        recoilDamage: 0,
        appliedStatus: "poison",
        statusReason: "",
    };
}

function getMoveDrainRatio(move: BattleMove): number {
    if (typeof move.drainRatio === "number" && Number.isFinite(move.drainRatio)) {
        return Math.max(0, Math.min(1, move.drainRatio));
    }
    const slug = normalizeMoveSlug(move);
    const inferred = DRAIN_RATIOS[slug];
    return typeof inferred === "number" && Number.isFinite(inferred) ? inferred : 0;
}

function getMoveHitCount(move: BattleMove, rng: () => number): number {
    const minHits = Math.max(1, Math.floor(readFiniteNumber(move.minHits, 1)));
    const maxHits = Math.max(
        minHits,
        Math.floor(readFiniteNumber(move.maxHits, minHits))
    );

    if (minHits === maxHits) return minHits;

    if (minHits === 2 && maxHits === 5) {
        const roll = rng();
        if (roll < 0.35) return 2;
        if (roll < 0.7) return 3;
        if (roll < 0.85) return 4;
        return 5;
    }

    return minHits + Math.floor(rng() * (maxHits - minHits + 1));
}

function resolveRng(
    rngOrOptions: (() => number) | ResolveAttackOptions
): () => number {
    if (typeof rngOrOptions === "function") {
        return rngOrOptions;
    }
    if (isRecord(rngOrOptions) && typeof rngOrOptions.rng === "function") {
        return rngOrOptions.rng as () => number;
    }
    return Math.random;
}

function resolveDefenderProtected(
    rngOrOptions: (() => number) | ResolveAttackOptions
): boolean {
    if (typeof rngOrOptions === "function") {
        return false;
    }
    return isRecord(rngOrOptions) && rngOrOptions.defenderProtected === true;
}

function resolveCriticalMultiplier(
    rngOrOptions: (() => number) | ResolveAttackOptions
): number {
    if (typeof rngOrOptions === "function") {
        return CRITICAL_HIT_MULTIPLIER;
    }
    if (isRecord(rngOrOptions)) {
        return readFiniteNumber(
            rngOrOptions.criticalMultiplier,
            CRITICAL_HIT_MULTIPLIER
        );
    }
    return CRITICAL_HIT_MULTIPLIER;
}

function pickPrimaryBoostedStat(
    applied: StatChangeEntry[],
    fallback: StatBoostTarget
): StatBoostTarget {
    if (applied.length === 0) {
        return fallback;
    }
    for (let i = 0; i < applied.length; i += 1) {
        if (applied[i].stages > 0) {
            return applied[i].stat;
        }
    }
    return applied[0].stat;
}

function appendMessages(target: string[], source: string[]): void {
    for (let i = 0; i < source.length; i += 1) {
        target.push(source[i]);
    }
}

export function resolveAttack(
    attacker: BattleRuleCombatant,
    defender: BattleRuleCombatant,
    move: BattleMove,
    rngOrOptions: (() => number) | ResolveAttackOptions = Math.random
): AttackResult {
    const rng = resolveRng(rngOrOptions);
    const defenderProtected = resolveDefenderProtected(rngOrOptions);
    const criticalMultiplier = resolveCriticalMultiplier(rngOrOptions);

    const hit = rollAccuracy(move.accuracy, rng);
    if (!hit) {
        return createEmptyAttackResult(false, false, 1);
    }

    const statusEffect = getMoveStatusEffect(move);
    const selfStatChanges = getMoveSelfStatChanges(move);
    const enemyStatChanges = getMoveEnemyStatChanges(move);

    const statusTargetsEnemy =
        isRecord(statusEffect) &&
        (typeof statusEffect.target !== "string" ||
            statusEffect.target.trim().length === 0 ||
            statusEffect.target === "enemy");

    const isOffensiveOrDebuff =
        move.category !== "status" ||
        enemyStatChanges.length > 0 ||
        statusTargetsEnemy;

    if (defenderProtected && isOffensiveOrDebuff) {
        return createEmptyAttackResult(true, true, 1);
    }

    const effectiveness =
        move.category === "status"
            ? 1
            : getTypeEffectiveness(move.type, defender.types);

    if (move.category !== "status" && effectiveness === 0) {
        return createEmptyAttackResult(true, false, 0);
    }

    const hitCount = move.category === "status" ? 1 : getMoveHitCount(move, rng);
    let isCritical = false;
    let damage = 0;

    for (let hitIndex = 0; hitIndex < hitCount; hitIndex += 1) {
        const hitWasCritical =
            move.category !== "status" &&
            move.power > 0 &&
            effectiveness > 0 &&
            rollCriticalHit(move, rng);
        if (hitWasCritical) {
            isCritical = true;
        }
        damage += calculateDamage(
            attacker,
            defender,
            move,
            effectiveness,
            hitWasCritical,
            criticalMultiplier
        );
    }

    const defenderFaintedFromHit =
        move.category !== "status" && damage >= defender.currentHp;

    const drainRatio = getMoveDrainRatio(move);
    let healedAmount = 0;
    const moveHealRatio = readFiniteNumber(move.healRatio, 0);

    if (move.category === "status" && moveHealRatio > 0) {
        const clampedHealRatio = Math.max(0, Math.min(1, moveHealRatio));
        const desiredHeal = Math.max(1, Math.floor(attacker.maxHp * clampedHealRatio));
        const missingHp = Math.max(0, attacker.maxHp - attacker.currentHp);
        healedAmount = Math.min(desiredHeal, missingHp);
    } else if (damage > 0 && drainRatio > 0) {
        const desiredHeal = Math.max(1, Math.floor(damage * drainRatio));
        const missingHp = Math.max(0, attacker.maxHp - attacker.currentHp);
        healedAmount = Math.min(desiredHeal, missingHp);
    }

    const moveRecoilRatio = readFiniteNumber(move.recoilRatio, 0);
    let recoilDamage = 0;
    if (damage > 0 && moveRecoilRatio > 0) {
        recoilDamage = Math.max(1, Math.floor(damage * moveRecoilRatio));
    }

    const statChangeMessages: string[] = [];

    let boostedStat: StatBoostTarget = "attack";
    let boostedStats: StatChangeEntry[] = [];
    if (selfStatChanges.length > 0) {
        const selfResult = applyStatChangesToCombatant(attacker, selfStatChanges, rng);
        if (selfResult.applied.length > 0) {
            boostedStats = selfResult.applied;
            boostedStat = pickPrimaryBoostedStat(selfResult.applied, "attack");
        }
        appendMessages(statChangeMessages, selfResult.messages);
    }

    let debuffedStat: StatBoostTarget = "attack";
    let debuffedStats: StatChangeEntry[] = [];
    if (!defenderFaintedFromHit && enemyStatChanges.length > 0) {
        const enemyResult = applyStatChangesToCombatant(
            defender,
            enemyStatChanges,
            rng
        );
        if (enemyResult.applied.length > 0) {
            debuffedStats = enemyResult.applied;
            debuffedStat = enemyResult.applied[0].stat;
        }
        appendMessages(statChangeMessages, enemyResult.messages);
    }

    let appliedStatus: Exclude<StatusCondition, "none"> = "poison";
    let statusReason = "";

    const canApplySecondaryStatus =
        move.category === "status" ||
        (damage > 0 && !defenderFaintedFromHit);

    if (isRecord(statusEffect) && canApplySecondaryStatus) {
        const chance = readFiniteNumber(statusEffect.chance, 100);
        if (rollAccuracy(chance, rng)) {
            const statusTarget =
                statusEffect.target === "self" ? attacker : defender;
            const nextStatus = statusEffect.status as Exclude<
                StatusCondition,
                "none"
            >;
            const res = applyStatusCondition(statusTarget, nextStatus, rng);
            if (res.applied) {
                appliedStatus = nextStatus;
            }
            if (typeof res.message === "string") {
                statusReason = res.message;
            }
        }
    }

    return {
        hit: true,
        blockedByProtect: false,
        damage,
        effectiveness,
        isCritical,
        criticalMultiplier: isCritical ? criticalMultiplier : 1,
        boostedStat,
        boostedStats,
        debuffedStat,
        debuffedStats,
        statChangeMessages,
        healedAmount,
        recoilDamage,
        appliedStatus,
        statusReason,
    };
}