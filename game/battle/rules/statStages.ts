import type {
    BattleRuleCombatant,
    StatBoostTarget,
    StatChangeEntry,
} from "./types";
import { MAX_STAT_STAGE, MIN_STAT_STAGE, STAT_LABELS_PT } from "./moveData";

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOwn(record: Record<string, unknown>, key: string): boolean {
    return Object.prototype.hasOwnProperty.call(record, key);
}

function toFiniteNumber(value: unknown, fallback: number): number {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function readStatLabel(stat: StatBoostTarget): string {
    const labelsRecord = STAT_LABELS_PT as unknown as Record<string, unknown>;
    if (isRecord(labelsRecord) && hasOwn(labelsRecord, stat)) {
        const candidate = labelsRecord[stat];
        if (typeof candidate === "string" && candidate.trim().length > 0) {
            return candidate.trim();
        }
    }
    return stat;
}

function readCombatantStage(
    statStages: unknown,
    stat: StatBoostTarget
): number {
    if (!isRecord(statStages) || !hasOwn(statStages, stat)) {
        return 0;
    }
    return toFiniteNumber(statStages[stat], 0);
}

function readCombatantStatValue(
    combatant: BattleRuleCombatant,
    stat: StatBoostTarget
): number {
    const record = combatant as unknown as Record<string, unknown>;
    if (!isRecord(record) || !hasOwn(record, stat)) {
        return 1;
    }
    return Math.max(1, toFiniteNumber(record[stat], 1));
}

function writeCombatantStatValue(
    combatant: BattleRuleCombatant,
    stat: StatBoostTarget,
    nextValue: number
): void {
    const record = combatant as unknown as Record<string, unknown>;
    if (isRecord(record)) {
        record[stat] = Math.max(1, Math.round(toFiniteNumber(nextValue, 1)));
    }
}

export function getStatStageMultiplier(stage: number): number {
    const safeStage = toFiniteNumber(stage, 0);
    const clamped = Math.max(MIN_STAT_STAGE, Math.min(MAX_STAT_STAGE, safeStage));
    if (clamped >= 0) {
        return (2 + clamped) / 2;
    }
    return 2 / (2 + Math.abs(clamped));
}

export function getNextStatStage(currentStage: number, delta: number): number {
    const safeCurrent = toFiniteNumber(currentStage, 0);
    const safeDelta = toFiniteNumber(delta, 0);
    return Math.max(
        MIN_STAT_STAGE,
        Math.min(MAX_STAT_STAGE, safeCurrent + safeDelta)
    );
}

function formatStatChangeMessage(
    combatantName: string,
    stat: StatBoostTarget,
    appliedDelta: number,
    attemptedDelta: number
): string {
    const statLabel = readStatLabel(stat);
    const safeAttempted = toFiniteNumber(attemptedDelta, 0);

    if (appliedDelta === 0) {
        const direction = safeAttempted >= 0 ? "subir" : "cair";
        return `${statLabel} de ${combatantName} não pode ${direction} mais!`;
    }

    const absDelta = Math.abs(appliedDelta);
    const intensity =
        absDelta >= 3 ? "drasticamente" : absDelta === 2 ? "muito" : "";
    const verb = appliedDelta > 0 ? "subiu" : "caiu";

    if (intensity.length > 0) {
        return `${statLabel} de ${combatantName} ${verb} ${intensity}!`;
    }
    return `${statLabel} de ${combatantName} ${verb}!`;
}

export function applyStatChangesToCombatant(
    target: BattleRuleCombatant,
    changes: StatChangeEntry[],
    rng: () => number = Math.random
): {
    applied: StatChangeEntry[];
    messages: string[];
} {
    if (!isRecord(target.statStages)) {
        target.statStages = {};
    }

    const applied: StatChangeEntry[] = [];
    const messages: string[] = [];
    const safeChanges = Array.isArray(changes) ? changes : [];

    for (let i = 0; i < safeChanges.length; i += 1) {
        const entry = safeChanges[i];
        if (!isRecord(entry)) continue;

        const stat = readStatLabel(entry.stat as StatBoostTarget) as StatBoostTarget;
        const rawStages = toFiniteNumber(entry.stages, 0);
        if (rawStages === 0) continue;

        const rawChance = toFiniteNumber(entry.chance, 100);
        const clampedChance = Math.max(0, Math.min(100, rawChance));
        if (clampedChance <= 0 || !(rng() * 100 < clampedChance)) continue;

        const prevStage = readCombatantStage(target.statStages, stat);
        const nextStage = getNextStatStage(prevStage, rawStages);
        const actualDelta = nextStage - prevStage;

        if (actualDelta === 0) {
            messages.push(
                formatStatChangeMessage(target.name, stat, 0, rawStages)
            );
            continue;
        }

        const prevMult = getStatStageMultiplier(prevStage);
        const nextMult = getStatStageMultiplier(nextStage);
        const ratio = prevMult !== 0 ? nextMult / prevMult : 1;

        target.statStages[stat] = nextStage;
        const currentStatValue = readCombatantStatValue(target, stat);
        writeCombatantStatValue(target, stat, currentStatValue * ratio);

        applied.push({
            stat,
            stages: actualDelta,
            chance: clampedChance,
        });
        messages.push(
            formatStatChangeMessage(target.name, stat, actualDelta, rawStages)
        );
    }

    return { applied, messages };
}