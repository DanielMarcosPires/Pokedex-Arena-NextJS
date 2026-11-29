import {
    getTypeEffectiveness,
    type BattleMove,
    type MoveCategory,
    type PokemonType,
    type StatBoostTarget,
} from "./effectiveness/getTypeEffectiveness";

export type { BattleMove, MoveCategory, PokemonType, StatBoostTarget };

export interface BattleRuleCombatant {
    name: string;
    types: string[];
    maxHp: number;
    currentHp: number;
    attack: number;
    defense: number;
    specialAttack: number;
    specialDefense: number;
    speed: number;
}

export interface AttackResult {
    hit: boolean;
    blockedByProtect?: boolean;
    damage: number;
    effectiveness: number;
    boostedStat?: StatBoostTarget;
    debuffedStat?: StatBoostTarget;
    healedAmount?: number;
    recoilDamage?: number;
}

export interface ProtectionTracker {
    consecutiveUses: number;
    protectedThisTurn: boolean;
}

export interface ResolveAttackOptions {
    rng?: () => number;
    defenderProtected?: boolean;
}

export const MAX_STAT_STAGE = 5;

const DRAIN_RATIOS: Record<string, number> = {
    absorb: 0.5,
    "mega-drain": 0.5,
    "giga-drain": 0.5,
    "drain-punch": 0.5,
    "leech-life": 0.5,
    "draining-kiss": 0.75,
};

function getMoveDrainRatio(move: BattleMove): number {
    const moveWithDrain = move as BattleMove & { drainRatio?: number };
    if (typeof moveWithDrain.drainRatio === "number") {
        return Math.max(0, Math.min(1, moveWithDrain.drainRatio));
    }

    const rawKey = (move.id || move.name || "").trim().toLowerCase();
    const slug = rawKey.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return DRAIN_RATIOS[slug] ?? 0;
}

export function getNextStatStage(currentStage: number, delta: number): number {
    return Math.max(0, Math.min(MAX_STAT_STAGE, currentStage + delta));
}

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
    if (player.speed >= enemy.speed) {
        return { first: "player", second: "enemy" };
    }
    return { first: "enemy", second: "player" };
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
    effectiveness = 1
): number {
    if (move.category === "status" || move.power <= 0 || effectiveness === 0) {
        return 0;
    }

    const isSpecial = move.category === "special";
    const atk = isSpecial ? attacker.specialAttack : attacker.attack;
    const def = isSpecial ? defender.specialDefense : defender.defense;

    const rawDamage = (move.power * (atk / Math.max(1, def))) / 5 + 2;
    return Math.max(1, Math.round(rawDamage * effectiveness));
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

    const hit = rollAccuracy(move.accuracy, rng);
    if (!hit) {
        return { hit: false, damage: 0, effectiveness: 1 };
    }

    const moveWithExtras = move as BattleMove & {
        targetDebuff?: { stat: StatBoostTarget; stages: number };
        healRatio?: number;
        recoilRatio?: number;
    };

    if (move.category === "status" && move.selfBoost) {
        const { stat, stages } = move.selfBoost;
        const factor =
            stages > 0 ? 1 + stages * 0.5 : 1 / (1 + Math.abs(stages) * 0.5);
        attacker[stat] = Math.max(1, Math.round(attacker[stat] * factor));

        return {
            hit: true,
            damage: 0,
            effectiveness: 1,
            boostedStat: stat,
        };
    }

    const isOffensiveOrDebuff =
        move.category !== "status" || Boolean(moveWithExtras.targetDebuff);
    if (defenderProtected && isOffensiveOrDebuff) {
        return {
            hit: true,
            blockedByProtect: true,
            damage: 0,
            effectiveness: 1,
        };
    }

    const effectiveness = getTypeEffectiveness(move.type, defender.types);
    const damage = calculateDamage(attacker, defender, move, effectiveness);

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

    let debuffedStat: StatBoostTarget | undefined;
    if (moveWithExtras.targetDebuff) {
        const { stat, stages } = moveWithExtras.targetDebuff;
        const factor =
            stages > 0 ? 1 / (1 + stages * 0.5) : 1 + Math.abs(stages) * 0.5;
        defender[stat] = Math.max(1, Math.round(defender[stat] * factor));
        debuffedStat = stat;
    }

    return {
        hit: true,
        damage,
        effectiveness,
        debuffedStat,
        healedAmount: healedAmount > 0 ? healedAmount : undefined,
        recoilDamage,
    };
}

export function getMoveEffectiveness(
    moveType: string,
    defenderTypes: string[]
): number {
    if (!moveType || !defenderTypes.length) return 1;
    return getTypeEffectiveness(
        moveType as PokemonType,
        defenderTypes as PokemonType[]
    );
}

export function getEffectivenessBadge(multiplier: number): {
    label: string;
    className: string;
} | null {
    if (multiplier >= 2) {
        return {
            label: multiplier >= 4 ? "SUPER EFETIVO (4x)" : "SUPER EFETIVO (2x)",
            className: "border-emerald-400/60 bg-emerald-500/20 text-emerald-200",
        };
    }
    if (multiplier === 0) {
        return {
            label: "SEM EFEITO (0x)",
            className: "border-slate-600 bg-slate-800/80 text-slate-400",
        };
    }
    if (multiplier < 1) {
        return {
            label: `POUCO EFETIVO (${multiplier}x)`,
            className: "border-amber-500/40 bg-amber-500/10 text-amber-200/90",
        };
    }
    return null;
}