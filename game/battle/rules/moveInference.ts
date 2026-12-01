import type { BattleMove } from "./../effectiveness/getTypeEffectiveness";
import type { StatChangeEntry, StatBoostTarget, StatusMoveEffect } from "./types";
import { INFERRED_STATUS_MOVES, INFERRED_SELF_STAT_MOVES, INFERRED_ENEMY_STAT_MOVES } from "./moveData";

export function normalizeMoveSlug(move: BattleMove): string {
    const rawKey = (move.id || move.name || "").trim().toLowerCase();
    return rawKey.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function getMoveStatusEffect(move: BattleMove): StatusMoveEffect | undefined {
    const moveWithStatus = move as BattleMove & { statusEffect?: StatusMoveEffect };
    if (moveWithStatus.statusEffect) {
        return moveWithStatus.statusEffect;
    }
    return INFERRED_STATUS_MOVES[normalizeMoveSlug(move)];
}

export function getMoveSelfStatChanges(move: BattleMove): StatChangeEntry[] {
    const moveWithStats = move as BattleMove & {
        selfBoosts?: StatChangeEntry[];
    };
    if (Array.isArray(moveWithStats.selfBoosts) && moveWithStats.selfBoosts.length > 0) {
        return moveWithStats.selfBoosts;
    }
    if (move.selfBoost) {
        return [{ stat: move.selfBoost.stat, stages: move.selfBoost.stages, chance: 100 }];
    }
    return INFERRED_SELF_STAT_MOVES[normalizeMoveSlug(move)] ?? [];
}

export function getMoveEnemyStatChanges(move: BattleMove): StatChangeEntry[] {
    const moveWithDebuff = move as BattleMove & {
        targetDebuff?: { stat: StatBoostTarget; stages: number; chance?: number };
        targetDebuffs?: StatChangeEntry[];
    };
    if (Array.isArray(moveWithDebuff.targetDebuffs) && moveWithDebuff.targetDebuffs.length > 0) {
        return moveWithDebuff.targetDebuffs;
    }
    if (moveWithDebuff.targetDebuff) {
        const rawStages = moveWithDebuff.targetDebuff.stages;
        const normalizedStages = rawStages > 0 ? -rawStages : rawStages;
        return [
            {
                stat: moveWithDebuff.targetDebuff.stat,
                stages: normalizedStages,
                chance: moveWithDebuff.targetDebuff.chance ?? 100,
            },
        ];
    }
    return INFERRED_ENEMY_STAT_MOVES[normalizeMoveSlug(move)] ?? [];
}

