import type { BattleMove } from "./../effectiveness/getTypeEffectiveness";
import type { BattleRuleCombatant, ResolveAttackOptions, AttackResult, StatBoostTarget, StatChangeEntry, StatusCondition } from "./types";
import { getTypeEffectiveness } from "./../effectiveness/getTypeEffectiveness";
import { applyStatChangesToCombatant } from "./statStages";
import { rollAccuracy, calculateDamage } from "./combatCalculations";
import { rollCriticalHit } from "./combatCalculations";
import { getMoveStatusEffect, getMoveSelfStatChanges, getMoveEnemyStatChanges } from "./moveInference";
import { applyStatusCondition } from "./statusConditions";
import { CRITICAL_HIT_MULTIPLIER, DRAIN_RATIOS } from "./moveData";
import { normalizeMoveSlug } from "./moveInference";

function getMoveDrainRatio(move: BattleMove): number {
    const moveWithDrain = move as BattleMove & { drainRatio?: number };
    if (typeof moveWithDrain.drainRatio === "number") {
        return Math.max(0, Math.min(1, moveWithDrain.drainRatio));
    }
    const slug = normalizeMoveSlug(move);
    return DRAIN_RATIOS[slug] ?? 0;
}

export function resolveAttack(
    attacker: BattleRuleCombatant,
    defender: BattleRuleCombatant,
    move: BattleMove,
    rngOrOptions: (() => number) | ResolveAttackOptions = Math.random
): AttackResult {
    const rng =
        typeof rngOrOptions === "function"
            ? rngOrOptions
            : (rngOrOptions.rng ?? Math.random);
    const defenderProtected =
        typeof rngOrOptions === "function"
            ? false
            : Boolean(rngOrOptions.defenderProtected);
    const criticalMultiplier =
        typeof rngOrOptions === "function"
            ? CRITICAL_HIT_MULTIPLIER
            : (rngOrOptions.criticalMultiplier ?? CRITICAL_HIT_MULTIPLIER);

    const hit = rollAccuracy(move.accuracy, rng);
    if (!hit) {
        return { hit: false, damage: 0, effectiveness: 1, isCritical: false };
    }

    const moveWithExtras = move as BattleMove & {
        healRatio?: number;
        recoilRatio?: number;
    };

    const statusEffect = getMoveStatusEffect(move);
    const selfStatChanges = getMoveSelfStatChanges(move);
    const enemyStatChanges = getMoveEnemyStatChanges(move);

    const isOffensiveOrDebuff =
        move.category !== "status" ||
        enemyStatChanges.length > 0 ||
        Boolean(statusEffect && (statusEffect.target ?? "enemy") === "enemy");

    if (defenderProtected && isOffensiveOrDebuff) {
        return {
            hit: true,
            blockedByProtect: true,
            damage: 0,
            effectiveness: 1,
            isCritical: false,
        };
    }

    const effectiveness =
        move.category === "status" ? 1 : getTypeEffectiveness(move.type, defender.types);

    if (move.category !== "status" && effectiveness === 0) {
        return {
            hit: true,
            damage: 0,
            effectiveness: 0,
            isCritical: false,
        };
    }

    const isCritical =
        move.category !== "status" &&
        move.power > 0 &&
        effectiveness > 0 &&
        rollCriticalHit(move, rng);

    const damage =
        move.category === "status"
            ? 0
            : calculateDamage(
                  attacker,
                  defender,
                  move,
                  effectiveness,
                  isCritical,
                  criticalMultiplier
              );

    const drainRatio = getMoveDrainRatio(move);
    let healedAmount = 0;

    if (damage > 0 && drainRatio > 0) {
        const desiredHeal = Math.max(1, Math.round(damage * drainRatio));
        const missingHp = Math.max(0, attacker.maxHp - attacker.currentHp);
        healedAmount = Math.min(desiredHeal, missingHp);
    }

    let recoilDamage: number | undefined;
    if (damage > 0 && moveWithExtras.recoilRatio && moveWithExtras.recoilRatio > 0) {
        recoilDamage = Math.max(1, Math.round(damage * moveWithExtras.recoilRatio));
    }

    const statChangeMessages: string[] = [];

    let boostedStat: StatBoostTarget | undefined;
    let boostedStats: StatChangeEntry[] | undefined;
    if (selfStatChanges.length > 0) {
        const selfResult = applyStatChangesToCombatant(attacker, selfStatChanges, rng);
        if (selfResult.applied.length > 0) {
            boostedStats = selfResult.applied;
            const firstPositive = selfResult.applied.find((s) => s.stages > 0);
            boostedStat = (firstPositive ?? selfResult.applied[0]).stat;
        }
        statChangeMessages.push(...selfResult.messages);
    }

    let debuffedStat: StatBoostTarget | undefined;
    let debuffedStats: StatChangeEntry[] | undefined;
    if (enemyStatChanges.length > 0) {
        const enemyResult = applyStatChangesToCombatant(defender, enemyStatChanges, rng);
        if (enemyResult.applied.length > 0) {
            debuffedStats = enemyResult.applied;
            debuffedStat = enemyResult.applied[0].stat;
        }
        statChangeMessages.push(...enemyResult.messages);
    }

    let appliedStatus: Exclude<StatusCondition, "none"> | undefined;
    let statusReason: string | undefined;

    if (statusEffect && (damage > 0 || move.category === "status")) {
        const chance = statusEffect.chance ?? 100;
        if (rollAccuracy(chance, rng)) {
            const statusTarget =
                statusEffect.target === "self" ? attacker : defender;
            const res = applyStatusCondition(statusTarget, statusEffect.status, rng);
            if (res.applied) {
                appliedStatus = statusEffect.status;
            }
            statusReason = res.message;
        }
    }

    return {
        hit: true,
        damage,
        effectiveness,
        isCritical,
        criticalMultiplier: isCritical ? criticalMultiplier : 1,
        boostedStat,
        boostedStats,
        debuffedStat,
        debuffedStats,
        statChangeMessages: statChangeMessages.length > 0 ? statChangeMessages : undefined,
        healedAmount: healedAmount > 0 ? healedAmount : undefined,
        recoilDamage,
        appliedStatus,
        statusReason,
    };
}

