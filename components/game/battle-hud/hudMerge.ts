import type { BattleSide, RenderedMoveEffect } from "@/game/battle/BattleRenderer";
import type { PartySlotSummary } from "@/game/scenes/BattleScene";
import { INITIAL_HUD, type HudPhase, type HudState } from "./hudContracts";
import {
    hasAlivePartySlot,
    isRenderedMoveEffect,
    mergeSideTimers,
} from "./hudPayloadValidators";

export { INITIAL_HUD, type HudPhase, type HudState };
export { toFrontSpriteUrl } from "@/game/battle/spriteUtils";

function nonNegativeNumber(value: unknown, fallback: number): number {
    if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
    return Math.max(0, value);
}

function mergeStatStages(
    value: unknown,
    fallback: HudState["playerStatStages"]
): HudState["playerStatStages"] {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        return fallback;
    }
    return value as HudState["playerStatStages"];
}

function mergeWinnerSide(
    value: unknown,
    fallback: BattleSide | null
): BattleSide | null {
    if (value === "player" || value === "enemy" || value === null) return value;
    return fallback;
}

function mergeMoveEffect(
    value: unknown,
    fallback: RenderedMoveEffect | null
): RenderedMoveEffect | null {
    if (value === null) return null;
    if (isRenderedMoveEffect(value)) return value;
    return fallback;
}

export function reconcileWinnerSide(
    phase: HudPhase,
    candidateWinner: BattleSide | null,
    playerParty: PartySlotSummary[],
    enemyParty: PartySlotSummary[]
): BattleSide | null {
    if (phase !== "finished") return candidateWinner;

    const playerAlive = hasAlivePartySlot(playerParty);
    const enemyAlive = hasAlivePartySlot(enemyParty);

    if (!playerAlive && enemyAlive) return "enemy";
    if (!enemyAlive && playerAlive) return "player";
    return candidateWinner;
}

export function mergeHudState(prev: HudState, payload: unknown): HudState {
    if (!payload || typeof payload !== "object") return prev;
    const data = payload as Partial<HudState>;

    const nextPhase = data.phase ?? prev.phase;
    const nextPlayerParty = Array.isArray(data.playerParty) ? data.playerParty : prev.playerParty;
    const nextEnemyParty = Array.isArray(data.enemyParty) ? data.enemyParty : prev.enemyParty;
    const rawWinnerSide = mergeWinnerSide(data.winnerSide, prev.winnerSide);

    return {
        phase: nextPhase,
        turnPhase: data.turnPhase ?? prev.turnPhase,
        moves: Array.isArray(data.moves) ? data.moves : prev.moves,
        selectedMoveIndex:
            typeof data.selectedMoveIndex === "number" ? data.selectedMoveIndex : prev.selectedMoveIndex,
        playerHp: typeof data.playerHp === "number" ? data.playerHp : prev.playerHp,
        playerMaxHp: typeof data.playerMaxHp === "number" ? data.playerMaxHp : prev.playerMaxHp,
        playerStatStages: mergeStatStages(data.playerStatStages, prev.playerStatStages),
        enemyHp: typeof data.enemyHp === "number" ? data.enemyHp : prev.enemyHp,
        enemyMaxHp: typeof data.enemyMaxHp === "number" ? data.enemyMaxHp : prev.enemyMaxHp,
        playerParty: nextPlayerParty,
        enemyParty: nextEnemyParty,
        playerActiveIndexes: Array.isArray(data.playerActiveIndexes)
            ? data.playerActiveIndexes
            : prev.playerActiveIndexes,
        enemyActiveIndexes: Array.isArray(data.enemyActiveIndexes)
            ? data.enemyActiveIndexes
            : prev.enemyActiveIndexes,
        shake: mergeSideTimers(data.shake, prev.shake),
        attackTimer: mergeSideTimers(data.attackTimer, prev.attackTimer),
        activeMoveEffect: mergeMoveEffect(data.activeMoveEffect, prev.activeMoveEffect),
        introTimer: nonNegativeNumber(data.introTimer, prev.introTimer),
        victoryElapsed: nonNegativeNumber(data.victoryElapsed, prev.victoryElapsed),
        winnerSide: reconcileWinnerSide(nextPhase, rawWinnerSide, nextPlayerParty, nextEnemyParty),
        enemyTypes: Array.isArray(data.enemyTypes) ? data.enemyTypes : prev.enemyTypes,
        message: typeof data.message === "string" ? data.message : prev.message,
    };
}