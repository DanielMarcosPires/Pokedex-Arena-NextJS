import type {
    BattleRuleCombatant,
    EndOfTurnStatusResult,
    PreMoveCheckResult,
    StatusCondition,
} from "./types";

function readFiniteNumber(value: unknown, fallback: number): number {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function readStatusCondition(value: unknown): StatusCondition {
    if (typeof value !== "string") {
        return "none";
    }
    const clean = value.trim().toLowerCase();
    if (
        clean === "sleep" ||
        clean === "poison" ||
        clean === "bad-poison" ||
        clean === "burn" ||
        clean === "paralysis" ||
        clean === "freeze"
    ) {
        return clean;
    }
    return "none";
}

function normalizeCombatantTypes(rawTypes: unknown): string[] {
    const normalized: string[] = [];
    if (!Array.isArray(rawTypes)) {
        return normalized;
    }
    for (let i = 0; i < rawTypes.length; i += 1) {
        const entry = rawTypes[i];
        if (typeof entry === "string") {
            const clean = entry.trim().toLowerCase();
            if (clean.length > 0) {
                normalized.push(clean);
            }
        }
    }
    return normalized;
}

function hasType(types: readonly string[], targetType: string): boolean {
    for (let i = 0; i < types.length; i += 1) {
        if (types[i] === targetType) {
            return true;
        }
    }
    return false;
}

export function canInflictStatus(
    target: BattleRuleCombatant,
    status: Exclude<StatusCondition, "none">
): { allowed: boolean; reason: string } {
    const currentStatus = readStatusCondition(target.status);
    if (currentStatus !== "none") {
        return {
            allowed: false,
            reason: `${target.name} já está sob efeito de outra condição de status!`,
        };
    }

    const types = normalizeCombatantTypes(target.types);

    if (
        (status === "poison" || status === "bad-poison") &&
        (hasType(types, "poison") || hasType(types, "steel"))
    ) {
        return {
            allowed: false,
            reason: `${target.name} é imune a veneno!`,
        };
    }

    if (status === "burn" && hasType(types, "fire")) {
        return {
            allowed: false,
            reason: `${target.name} é imune a queimadura!`,
        };
    }

    if (status === "paralysis" && hasType(types, "electric")) {
        return {
            allowed: false,
            reason: `${target.name} é imune à paralisia!`,
        };
    }

    if (status === "freeze" && hasType(types, "ice")) {
        return {
            allowed: false,
            reason: `${target.name} é imune a congelamento!`,
        };
    }

    return {
        allowed: true,
        reason: "",
    };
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
            message:
                check.reason.length > 0
                    ? check.reason
                    : `Não teve efeito em ${target.name}!`,
        };
    }

    target.status = status;
    target.sleepTurns = 0;
    target.toxicTurns = 0;

    if (status === "sleep") {
        target.sleepTurns = 1 + Math.floor(rng() * 3);
        return { applied: true, message: `${target.name} caiu no sono!` };
    }

    if (status === "bad-poison") {
        target.toxicTurns = 1;
        return {
            applied: true,
            message: `${target.name} foi gravemente envenenado!`,
        };
    }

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
    const status = readStatusCondition(combatant.status);

    if (status === "sleep") {
        const remaining = readFiniteNumber(combatant.sleepTurns, 1);
        if (remaining > 1) {
            combatant.sleepTurns = remaining - 1;
            return {
                canAct: false,
                message: `${combatant.name} está dormindo profundamente...`,
                statusCleared: false,
            };
        }

        combatant.sleepTurns = 0;
        combatant.toxicTurns = 0;
        combatant.status = "none";
        return {
            canAct: true,
            statusCleared: true,
            message: `${combatant.name} acordou!`,
        };
    }

    if (status === "freeze") {
        if (rng() < 0.2) {
            combatant.sleepTurns = 0;
            combatant.toxicTurns = 0;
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
            statusCleared: false,
        };
    }

    if (status === "paralysis" && rng() < 0.25) {
        return {
            canAct: false,
            message: `${combatant.name} está paralisado! Não conseguiu se mover!`,
            statusCleared: false,
        };
    }

    return {
        canAct: true,
        message: "",
        statusCleared: false,
    };
}

export function applyEndOfTurnStatusDamage(
    combatant: BattleRuleCombatant
): EndOfTurnStatusResult {
    const currentHp = readFiniteNumber(combatant.currentHp, 0);
    const maxHp = Math.max(1, readFiniteNumber(combatant.maxHp, 1));

    if (currentHp <= 0) {
        return {
            damage: 0,
            message: "",
            status: "poison",
        };
    }

    const status = readStatusCondition(combatant.status);

    if (status === "poison") {
        const damage = Math.max(1, Math.floor(maxHp / 8));
        combatant.currentHp = Math.max(0, currentHp - damage);
        return {
            damage,
            status: "poison",
            message: `${combatant.name} sofreu ${damage} de dano por envenenamento!`,
        };
    }

    if (status === "bad-poison") {
        const turnCount = Math.max(1, readFiniteNumber(combatant.toxicTurns, 1));
        const damage = Math.max(1, Math.floor((maxHp * turnCount) / 16));
        combatant.toxicTurns = turnCount + 1;
        combatant.currentHp = Math.max(0, currentHp - damage);
        return {
            damage,
            status: "bad-poison",
            message: `${combatant.name} sofreu ${damage} de dano por toxina!`,
        };
    }

    if (status === "burn") {
        const damage = Math.max(1, Math.floor(maxHp / 16));
        combatant.currentHp = Math.max(0, currentHp - damage);
        return {
            damage,
            status: "burn",
            message: `${combatant.name} sofreu ${damage} de dano de queimadura!`,
        };
    }

    return {
        damage: 0,
        status: "poison",
        message: ""
    };
}