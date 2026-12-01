import type { BattleRuleCombatant, StatChangeEntry, StatBoostTarget } from "./types";
import { MIN_STAT_STAGE, MAX_STAT_STAGE, STAT_LABELS_PT } from "./moveData";

export function getStatStageMultiplier(stage: number): number {
    const clamped = Math.max(MIN_STAT_STAGE, Math.min(MAX_STAT_STAGE, stage));
    if (clamped >= 0) {
        return (2 + clamped) / 2;
    }
    return 2 / (2 + Math.abs(clamped));
}

export function getNextStatStage(currentStage: number, delta: number): number {
    return Math.max(MIN_STAT_STAGE, Math.min(MAX_STAT_STAGE, currentStage + delta));
}

function formatStatChangeMessage(
    combatantName: string,
    stat: StatBoostTarget,
    appliedDelta: number,
    hitCap: boolean
): string {
    const statLabel = STAT_LABELS_PT[stat];
    if (hitCap && appliedDelta === 0) {
        return `${statLabel} de ${combatantName} não pode ${statLabel ? "mudar" : "alterar"} mais!`;
    }
    const absDelta = Math.abs(appliedDelta);
    const intensity = absDelta >= 3 ? "drasticamente" : absDelta === 2 ? "muito" : "";
    const verb = appliedDelta > 0 ? "subiu" : "caiu";
    return intensity
        ? `${statLabel} de ${combatantName} ${verb} ${intensity}!`
        : `${statLabel} de ${combatantName} ${verb}!`;
}

export function applyStatChangesToCombatant(
    target: BattleRuleCombatant,
    changes: StatChangeEntry[],
    rng: () => number = Math.random
): {
    applied: StatChangeEntry[];
    messages: string[];
} {
    if (!target.statStages) {
        target.statStages = {};
    }

    const applied: StatChangeEntry[] = [];
    const messages: string[] = [];

    for (const entry of changes) {
        if (!entry || entry.stages === 0) continue;
        const chance = entry.chance ?? 100;
        if (!(rng() * 100 <= Math.max(0, Math.min(100, chance)))) continue;

        const prevStage = target.statStages[entry.stat] ?? 0;
        const nextStage = getNextStatStage(prevStage, entry.stages);
        const actualDelta = nextStage - prevStage;

        if (actualDelta === 0) {
            const limitText = entry.stages > 0 ? "subir" : "cair";
            messages.push(
                `${STAT_LABELS_PT[entry.stat]} de ${target.name} não pode ${limitText} mais!`
            );
            continue;
        }

        const prevMult = getStatStageMultiplier(prevStage);
        const nextMult = getStatStageMultiplier(nextStage);
        const ratio = nextMult / prevMult;

        target.statStages[entry.stat] = nextStage;
        target[entry.stat] = Math.max(1, Math.round(target[entry.stat] * ratio));

        applied.push({ stat: entry.stat, stages: actualDelta });
        messages.push(formatStatChangeMessage(target.name, entry.stat, actualDelta, false));
    }

    return { applied, messages };
}

