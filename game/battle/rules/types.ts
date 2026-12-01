import type {
    BattleMove,
    MoveCategory,
    PokemonType,
    StatBoostTarget,
} from "../effectiveness/getTypeEffectiveness";

export type { BattleMove, MoveCategory, PokemonType, StatBoostTarget };

export type StatusCondition =
    | "none"
    | "poison"
    | "bad-poison"
    | "burn"
    | "paralysis"
    | "sleep"
    | "freeze";

export interface StatusMoveEffect {
    status: Exclude<StatusCondition, "none">;
    chance?: number; // 0 a 100 (padrão: 100 para golpe de status)
    target?: "self" | "enemy";
}

export interface StatChangeEntry {
    stat: StatBoostTarget;
    stages: number; // positivo aumenta, negativo reduz (ex.: +1, +2, -1, -2)
    chance?: number; // 0 a 100 (padrão: 100)
}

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
    status?: StatusCondition | null;
    sleepTurns?: number;
    toxicTurns?: number;
    statStages?: Partial<Record<StatBoostTarget, number>>;
}

export interface AttackResult {
    hit: boolean;
    blockedByProtect?: boolean;
    damage: number;
    effectiveness: number;
    isCritical?: boolean;
    criticalMultiplier?: number;
    boostedStat?: StatBoostTarget;
    boostedStats?: StatChangeEntry[];
    debuffedStat?: StatBoostTarget;
    debuffedStats?: StatChangeEntry[];
    statChangeMessages?: string[];
    healedAmount?: number;
    recoilDamage?: number;
    appliedStatus?: Exclude<StatusCondition, "none">;
    statusReason?: string;
}

export interface PreMoveCheckResult {
    canAct: boolean;
    message?: string;
    statusCleared?: boolean;
}

export interface EndOfTurnStatusResult {
    damage: number;
    status: Exclude<StatusCondition, "none" | "sleep" | "paralysis" | "freeze">;
    message: string;
}

export interface ProtectionTracker {
    consecutiveUses: number;
    protectedThisTurn: boolean;
}

export interface ResolveAttackOptions {
    rng?: () => number;
    defenderProtected?: boolean;
    criticalMultiplier?: number;
}

