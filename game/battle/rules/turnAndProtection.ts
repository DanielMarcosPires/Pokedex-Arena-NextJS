import type { BattleMove } from "./../effectiveness/getTypeEffectiveness";
import type { BattleRuleCombatant, ProtectionTracker } from "./types";
import { getEffectiveSpeed, rollAccuracy } from "./combatCalculations";

export function createProtectionTracker(): ProtectionTracker {
    return {
        consecutiveUses: 0,
        protectedThisTurn: false,
    };
}

export function getProtectSuccessChance(consecutiveUses: number): number {
    const chance = 100 / Math.pow(2, Math.max(0, consecutiveUses));
    return Math.max(1, Math.min(100, chance));
}

export function clearTurnProtection(tracker: ProtectionTracker): void {
    tracker.protectedThisTurn = false;
}

export function registerMoveForProtection(
    tracker: ProtectionTracker,
    moveName: string,
    rng: () => number = Math.random
): { isProtectMove: boolean; succeeded: boolean } {
    const slug = (moveName || "").trim().toLowerCase();
    const isProtectMove = slug === "protect" || slug === "detect";

    if (!isProtectMove) {
        tracker.consecutiveUses = 0;
        tracker.protectedThisTurn = false;
        return { isProtectMove: false, succeeded: false };
    }

    const chance = getProtectSuccessChance(tracker.consecutiveUses);
    const succeeded = rollAccuracy(chance, rng);

    if (succeeded) {
        tracker.consecutiveUses += 1;
        tracker.protectedThisTurn = true;
    } else {
        tracker.consecutiveUses = 0;
        tracker.protectedThisTurn = false;
    }

    return { isProtectMove: true, succeeded };
}

export function getMovePriority(move?: Partial<BattleMove> & { priority?: number }): number {
    return typeof move?.priority === "number" ? move.priority : 0;
}

export function getMoveTurnOrder(
    player: BattleRuleCombatant,
    enemy: BattleRuleCombatant,
    playerMove?: Partial<BattleMove> & { priority?: number },
    enemyMove?: Partial<BattleMove> & { priority?: number }
): { first: "player" | "enemy"; second: "player" | "enemy" } {
    const playerPriority = getMovePriority(playerMove);
    const enemyPriority = getMovePriority(enemyMove);

    if (playerPriority !== enemyPriority) {
        return playerPriority > enemyPriority
            ? { first: "player", second: "enemy" }
            : { first: "enemy", second: "player" };
    }

    return getTurnOrder(player, enemy);
}

export function getTurnOrder(
    player: BattleRuleCombatant,
    enemy: BattleRuleCombatant
): { first: "player" | "enemy"; second: "player" | "enemy" } {
    const playerSpeed = getEffectiveSpeed(player);
    const enemySpeed = getEffectiveSpeed(enemy);

    if (playerSpeed >= enemySpeed) {
        return { first: "player", second: "enemy" };
    }
    return { first: "enemy", second: "player" };
}


