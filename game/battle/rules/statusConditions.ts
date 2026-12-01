import type { BattleRuleCombatant, EndOfTurnStatusResult, PreMoveCheckResult, StatusCondition } from "./types";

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

    if (status === "paralysis" && types.includes("electric")) {
        return {
            allowed: false,
            reason: `${target.name} é imune à paralisia!`,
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

