import type { BattleMove } from "./../effectiveness/getTypeEffectiveness";
import type { BattleRuleCombatant } from "./types";
import { BASE_CRITICAL_HIT_CHANCE, HIGH_CRITICAL_HIT_CHANCE, CRITICAL_HIT_MULTIPLIER, HIGH_CRIT_MOVES } from "./moveData";
import { normalizeMoveSlug } from "./moveInference";

export function getCriticalHitChance(move: BattleMove): number {
    const moveWithCrit = move as BattleMove & {
        critChance?: number;
        highCrit?: boolean;
    };
    if (typeof moveWithCrit.critChance === "number") {
        return Math.max(0, Math.min(1, moveWithCrit.critChance));
    }
    if (typeof move.criticalStage === "number") {
        const chances = [
            BASE_CRITICAL_HIT_CHANCE,
            HIGH_CRITICAL_HIT_CHANCE,
            1 / 2,
            1,
        ];
        const stage = Math.max(0, Math.min(chances.length - 1, Math.floor(move.criticalStage)));
        return chances[stage];
    }
    if (moveWithCrit.highCrit || HIGH_CRIT_MOVES.has(normalizeMoveSlug(move))) {
        return HIGH_CRITICAL_HIT_CHANCE;
    }
    return BASE_CRITICAL_HIT_CHANCE;
}

export function rollCriticalHit(
    move: BattleMove,
    rng: () => number = Math.random
): boolean {
    if (move.category === "status" || move.power <= 0) {
        return false;
    }
    return rng() < getCriticalHitChance(move);
}

export function getEffectiveSpeed(combatant: BattleRuleCombatant): number {
    const baseSpeed = Math.max(1, combatant.speed);
    if (combatant.status === "paralysis") {
        return Math.max(1, Math.round(baseSpeed * 0.5));
    }
    return baseSpeed;
}

export function getEffectivePhysicalAttack(combatant: BattleRuleCombatant): number {
    const baseAtk = Math.max(1, combatant.attack);
    if (combatant.status === "burn") {
        return Math.max(1, Math.round(baseAtk * 0.5));
    }
    return baseAtk;
}
export function rollAccuracy(
    accuracy: number,
    rng: () => number = Math.random
): boolean {
    const clamped = Math.max(0, Math.min(100, accuracy));
    return rng() * 100 <= clamped;
}

export function calculateDamage(
    attacker: BattleRuleCombatant,
    defender: BattleRuleCombatant,
    move: BattleMove,
    effectiveness = 1,
    isCritical = false,
    criticalMultiplier = CRITICAL_HIT_MULTIPLIER
): number {
    if (move.category === "status" || move.power <= 0 || effectiveness === 0) {
        return 0;
    }

    const isSpecial = move.category === "special";
    const atk = isSpecial
        ? attacker.specialAttack
        : getEffectivePhysicalAttack(attacker);
    const def = isSpecial ? defender.specialDefense : defender.defense;

    const critFactor = isCritical ? criticalMultiplier : 1;
    const rawDamage = ((move.power * (atk / Math.max(1, def))) / 5 + 2) * critFactor;
    return Math.max(1, Math.round(rawDamage * effectiveness));
}

