import type { BattleMove } from "./../effectiveness/getTypeEffectiveness";
import type {
    StatBoostTarget,
    StatChangeEntry,
    StatusMoveEffect,
} from "./types";
import {
    INFERRED_ENEMY_STAT_MOVES,
    INFERRED_SELF_STAT_MOVES,
    INFERRED_STATUS_MOVES,
} from "./moveData";

interface MoveMetadataExtensions {
    statusEffect: StatusMoveEffect;
    selfBoosts: StatChangeEntry[];
    targetDebuff: {
        stat: StatBoostTarget;
        stages: number;
        chance: number;
    };
    targetDebuffs: StatChangeEntry[];
}

type ExtendedBattleMove = BattleMove & MoveMetadataExtensions;

export function normalizeMoveSlug(move: BattleMove): string {
    const rawKey = (move.id || move.name || "").trim().toLowerCase();
    return rawKey.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function getMoveStatusEffect(move: BattleMove): StatusMoveEffect | undefined {
    const extended = move as ExtendedBattleMove;
    if (extended.statusEffect) {
        return extended.statusEffect;
    }
    return INFERRED_STATUS_MOVES[normalizeMoveSlug(move)];
}

export function getMoveSelfStatChanges(move: BattleMove): StatChangeEntry[] {
    const extended = move as ExtendedBattleMove;

    if (Array.isArray(extended.selfBoosts) && extended.selfBoosts.length > 0) {
        return extended.selfBoosts;
    }

    if (move.selfBoost && move.selfBoost.stages !== 0) {
        return [
            {
                stat: move.selfBoost.stat,
                stages: move.selfBoost.stages,
                chance: 100,
            },
        ];
    }

    return INFERRED_SELF_STAT_MOVES[normalizeMoveSlug(move)] ?? [];
}

export function getMoveEnemyStatChanges(move: BattleMove): StatChangeEntry[] {
    const extended = move as ExtendedBattleMove;

    if (Array.isArray(extended.targetDebuffs) && extended.targetDebuffs.length > 0) {
        return extended.targetDebuffs.map((entry) => ({
            ...entry,
            stages: entry.stages > 0 ? -entry.stages : entry.stages,
        }));
    }

    if (extended.targetDebuff && extended.targetDebuff.stages !== 0) {
        const rawStages = extended.targetDebuff.stages;
        const normalizedStages = rawStages > 0 ? -rawStages : rawStages;
        return [
            {
                stat: extended.targetDebuff.stat,
                stages: normalizedStages,
                chance: extended.targetDebuff.chance ?? 100,
            },
        ];
    }

    return INFERRED_ENEMY_STAT_MOVES[normalizeMoveSlug(move)] ?? [];
}