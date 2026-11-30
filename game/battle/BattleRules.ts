import {
    getTypeEffectiveness,
    type BattleMove,
    type MoveCategory,
    type PokemonType,
    type StatBoostTarget,
} from "./effectiveness/getTypeEffectiveness";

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
}

export interface AttackResult {
    hit: boolean;
    blockedByProtect?: boolean;
    damage: number;
    effectiveness: number;
    isCritical?: boolean;
    criticalMultiplier?: number;
    boostedStat?: StatBoostTarget;
    debuffedStat?: StatBoostTarget;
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

export const MAX_STAT_STAGE = 5;
export const BASE_CRITICAL_HIT_CHANCE = 1 / 24;
export const HIGH_CRITICAL_HIT_CHANCE = 1 / 8;
export const CRITICAL_HIT_MULTIPLIER = 1.5;

const DRAIN_RATIOS: Record<string, number> = {
    absorb: 0.5,
    "mega-drain": 0.5,
    "giga-drain": 0.5,
    "drain-punch": 0.5,
    "leech-life": 0.5,
    "draining-kiss": 0.75,
};

const HIGH_CRIT_MOVES = new Set([
    "karate-chop",
    "razor-wind",
    "razor-leaf",
    "crabhammer",
    "slash",
    "aeroblast",
    "cross-chop",
    "air-cutter",
    "blaze-kick",
    "leaf-blade",
    "night-slash",
    "shadow-claw",
    "psycho-cut",
    "stone-edge",
    "spacial-rend",
]);

const INFERRED_STATUS_MOVES: Record<string, StatusMoveEffect> = {
    "sleep-powder": { status: "sleep", chance: 75, target: "enemy" },
    spore: { status: "sleep", chance: 100, target: "enemy" },
    hypnosis: { status: "sleep", chance: 60, target: "enemy" },
    yawn: { status: "sleep", chance: 100, target: "enemy" },
    "poison-powder": { status: "poison", chance: 75, target: "enemy" },
    "poison-gas": { status: "poison", chance: 90, target: "enemy" },
    toxic: { status: "bad-poison", chance: 90, target: "enemy" },
    "will-o-wisp": { status: "burn", chance: 85, target: "enemy" },
    "thunder-wave": { status: "paralysis", chance: 90, target: "enemy" },
    "stun-spore": { status: "paralysis", chance: 75, target: "enemy" },
    glare: { status: "paralysis", chance: 100, target: "enemy" },
    "sludge-bomb": { status: "poison", chance: 30, target: "enemy" },
    "sludge-wave": { status: "poison", chance: 10, target: "enemy" },
    "poison-jab": { status: "poison", chance: 30, target: "enemy" },
    ember: { status: "burn", chance: 10, target: "enemy" },
    flamethrower: { status: "burn", chance: 10, target: "enemy" },
    "fire-blast": { status: "burn", chance: 10, target: "enemy" },
    "fire-punch": { status: "burn", chance: 10, target: "enemy" },
    thunderbolt: { status: "paralysis", chance: 10, target: "enemy" },
    thunder: { status: "paralysis", chance: 30, target: "enemy" },
    "thunder-punch": { status: "paralysis", chance: 10, target: "enemy" },
    "body-slam": { status: "paralysis", chance: 30, target: "enemy" },
    "ice-beam": { status: "freeze", chance: 10, target: "enemy" },
    "ice-punch": { status: "freeze", chance: 10, target: "enemy" },
    blizzard: { status: "freeze", chance: 10, target: "enemy" },
};

function normalizeMoveSlug(move: BattleMove): string {
    const rawKey = (move.id || move.name || "").trim().toLowerCase();
    return rawKey.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function getMoveStatusEffect(move: BattleMove): StatusMoveEffect | undefined {
    const moveWithStatus = move as BattleMove & { statusEffect?: StatusMoveEffect };
    if (moveWithStatus.statusEffect) {
        return moveWithStatus.statusEffect;
    }
    return INFERRED_STATUS_MOVES[normalizeMoveSlug(move)];
}

export function getCriticalHitChance(move: BattleMove): number {
    const moveWithCrit = move as BattleMove & {
        critChance?: number;
        highCrit?: boolean;
    };
    if (typeof moveWithCrit.critChance === "number") {
        return Math.max(0, Math.min(1, moveWithCrit.critChance));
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

export function canInflictStatus(
    target: BattleRuleCombatant,
    status: Exclude<StatusCondition, "none">
): { allowed: boolean; reason?: string } {
    const currentStatus = target.status ?? "none";
    if (currentStatus !== "none") {
        return {
            allowed: false,
            reason: `${target.name} já está sob efeito de outra condição de status!`,
        };
    }

    const types = target.types.map((t) => t.toLowerCase());

    if (
        (status === "poison" || status === "bad-poison") &&
        (types.includes("poison") || types.includes("steel"))
    ) {
        return {
            allowed: false,
            reason: `${target.name} é imune a veneno!`,
        };
    }

    if (status === "burn" && types.includes("fire")) {
        return {
            allowed: false,
            reason: `${target.name} é imune a queimadura!`,
        };
    }

    if (status === "freeze" && types.includes("ice")) {
        return {
            allowed: false,
            reason: `${target.name} é imune a congelamento!`,
        };
    }

    return { allowed: true };
}

export function applyStatusCondition(
    target: BattleRuleCombatant,
    status: Exclude<StatusCondition, "none">,
    rng: () => number = Math.random
): { applied: boolean; message: string } {
    const check = canInflictStatus(target, status);
    if (!check.allowed) {
        return {
            applied: false,
            message: check.reason ?? `Não teve efeito em ${target.name}!`,
        };
    }

    target.status = status;

    if (status === "sleep") {
        target.sleepTurns = 1 + Math.floor(rng() * 3); // 1 a 3 turnos
        target.toxicTurns = 0;
        return { applied: true, message: `${target.name} caiu no sono!` };
    }

    if (status === "bad-poison") {
        target.toxicTurns = 1;
        target.sleepTurns = 0;
        return { applied: true, message: `${target.name} foi gravemente envenenado!` };
    }

    target.sleepTurns = 0;
    target.toxicTurns = 0;

    if (status === "poison") {
        return { applied: true, message: `${target.name} foi envenenado!` };
    }
    if (status === "burn") {
        return { applied: true, message: `${target.name} sofreu uma queimadura!` };
    }
    if (status === "paralysis") {
        return { applied: true, message: `${target.name} ficou paralisado!` };
    }
    return { applied: true, message: `${target.name} ficou congelado!` };
}

export function checkCanActBeforeMove(
    combatant: BattleRuleCombatant,
    rng: () => number = Math.random
): PreMoveCheckResult {
    const status = combatant.status ?? "none";

    if (status === "sleep") {
        const remaining = combatant.sleepTurns ?? 1;
        if (remaining > 1) {
            combatant.sleepTurns = remaining - 1;
            return {
                canAct: false,
                message: `${combatant.name} está dormindo profundamente...`,
            };
        }
        combatant.sleepTurns = 0;
        combatant.status = "none";
        return {
            canAct: true,
            statusCleared: true,
            message: `${combatant.name} acordou!`,
        };
    }

    if (status === "freeze") {
        if (rng() < 0.2) {
            combatant.status = "none";
            return {
                canAct: true,
                statusCleared: true,
                message: `${combatant.name} descongelou!`,
            };
        }
        return {
            canAct: false,
            message: `${combatant.name} está congelado e não consegue se mover!`,
        };
    }

    if (status === "paralysis") {
        if (rng() < 0.25) {
            return {
                canAct: false,
                message: `${combatant.name} está paralisado! Não conseguiu se mover!`,
            };
        }
    }

    return { canAct: true };
}

export function applyEndOfTurnStatusDamage(
    combatant: BattleRuleCombatant
): EndOfTurnStatusResult | null {
    if (combatant.currentHp <= 0) return null;
    const status = combatant.status ?? "none";

    if (status === "poison") {
        const damage = Math.max(1, Math.floor(combatant.maxHp / 8));
        combatant.currentHp = Math.max(0, combatant.currentHp - damage);
        return {
            damage,
            status: "poison",
            message: `${combatant.name} sofreu ${damage} de dano por envenenamento!`,
        };
    }

    if (status === "bad-poison") {
        const turnCount = Math.max(1, combatant.toxicTurns ?? 1);
        const damage = Math.max(1, Math.floor((combatant.maxHp * turnCount) / 16));
        combatant.toxicTurns = turnCount + 1;
        combatant.currentHp = Math.max(0, combatant.currentHp - damage);
        return {
            damage,
            status: "bad-poison",
            message: `${combatant.name} sofreu ${damage} de dano por toxina!`,
        };
    }

    if (status === "burn") {
        const damage = Math.max(1, Math.floor(combatant.maxHp / 16));
        combatant.currentHp = Math.max(0, combatant.currentHp - damage);
        return {
            damage,
            status: "burn",
            message: `${combatant.name} sofreu ${damage} de dano de queimadura!`,
        };
    }

    return null;
}

function getMoveDrainRatio(move: BattleMove): number {
    const moveWithDrain = move as BattleMove & { drainRatio?: number };
    if (typeof moveWithDrain.drainRatio === "number") {
        return Math.max(0, Math.min(1, moveWithDrain.drainRatio));
    }

    const slug = normalizeMoveSlug(move);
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
    const playerSpeed = getEffectiveSpeed(player);
    const enemySpeed = getEffectiveSpeed(enemy);

    if (playerSpeed >= enemySpeed) {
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
        targetDebuff?: { stat: StatBoostTarget; stages: number };
        healRatio?: number;
        recoilRatio?: number;
    };

    const statusEffect = getMoveStatusEffect(move);

    if (move.category === "status" && move.selfBoost) {
        const { stat, stages } = move.selfBoost;
        const factor =
            stages > 0 ? 1 + stages * 0.5 : 1 / (1 + Math.abs(stages) * 0.5);
        attacker[stat] = Math.max(1, Math.round(attacker[stat] * factor));

        return {
            hit: true,
            damage: 0,
            effectiveness: 1,
            isCritical: false,
            boostedStat: stat,
        };
    }

    const isOffensiveOrDebuff =
        move.category !== "status" ||
        Boolean(moveWithExtras.targetDebuff) ||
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

    const effectiveness = getTypeEffectiveness(move.type, defender.types);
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

    let debuffedStat: StatBoostTarget | undefined;
    if (moveWithExtras.targetDebuff) {
        const { stat, stages } = moveWithExtras.targetDebuff;
        const factor =
            stages > 0 ? 1 / (1 + stages * 0.5) : 1 + Math.abs(stages) * 0.5;
        defender[stat] = Math.max(1, Math.round(defender[stat] * factor));
        debuffedStat = stat;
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
        debuffedStat,
        healedAmount: healedAmount > 0 ? healedAmount : undefined,
        recoilDamage,
        appliedStatus,
        statusReason,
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