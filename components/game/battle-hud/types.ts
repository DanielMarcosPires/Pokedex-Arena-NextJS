import type { BattleMove, StatBoostTarget } from "@/game/battle/BattleRules";
import type { BattleTurnPhase } from "@/game/battle/TurnPhases";
import type { PartySlotSummary } from "@/game/scenes/BattleScene";

export type HudPhase = "choosing" | "executing" | "switching" | "finished";

export interface HudState {
    phase: HudPhase;
    turnPhase: BattleTurnPhase;
    moves: BattleMove[];
    selectedMoveIndex: number;
    playerHp: number;
    playerMaxHp: number;
    playerStatStages: Partial<Record<StatBoostTarget, number>>;
    enemyHp: number;
    enemyMaxHp: number;
    enemyTypes: string[];
    playerParty: PartySlotSummary[];
    enemyParty: PartySlotSummary[];
    playerActiveIndexes: number[];
    enemyActiveIndexes: number[];
    message: string;
}

export const INITIAL_HUD: HudState = {
    phase: "choosing",
    turnPhase: "initial",
    moves: [],
    selectedMoveIndex: 0,
    playerHp: 100,
    playerMaxHp: 100,
    playerStatStages: {},
    enemyHp: 100,
    enemyMaxHp: 100,
    enemyTypes: [],
    playerParty: [],
    enemyParty: [],
    playerActiveIndexes: [0],
    enemyActiveIndexes: [0],
    message: "",
};

export function toFrontSpriteUrl(url?: string): string {
    if (!url) return "";
    return url.replace("/back/", "/");
}

export function mergeHudState(prev: HudState, payload: unknown): HudState {
    if (!payload || typeof payload !== "object") return prev;
    const data = payload as Partial<HudState>;

    return {
        phase: data.phase ?? prev.phase,
        turnPhase: data.turnPhase ?? prev.turnPhase,
        moves: Array.isArray(data.moves) ? data.moves : prev.moves,
        selectedMoveIndex:
            typeof data.selectedMoveIndex === "number" ? data.selectedMoveIndex : prev.selectedMoveIndex,
        playerHp: typeof data.playerHp === "number" ? data.playerHp : prev.playerHp,
        playerMaxHp: typeof data.playerMaxHp === "number" ? data.playerMaxHp : prev.playerMaxHp,
        playerStatStages:
            data.playerStatStages && typeof data.playerStatStages === "object"
                ? data.playerStatStages
                : prev.playerStatStages,
        enemyHp: typeof data.enemyHp === "number" ? data.enemyHp : prev.enemyHp,
        enemyMaxHp: typeof data.enemyMaxHp === "number" ? data.enemyMaxHp : prev.enemyMaxHp,
        playerParty: Array.isArray(data.playerParty) ? data.playerParty : prev.playerParty,
        enemyParty: Array.isArray(data.enemyParty) ? data.enemyParty : prev.enemyParty,
        playerActiveIndexes: Array.isArray(data.playerActiveIndexes)
            ? data.playerActiveIndexes
            : prev.playerActiveIndexes,
        enemyActiveIndexes: Array.isArray(data.enemyActiveIndexes)
            ? data.enemyActiveIndexes
            : prev.enemyActiveIndexes,
        enemyTypes: Array.isArray(data.enemyTypes) ? data.enemyTypes : prev.enemyTypes,
        message: typeof data.message === "string" ? data.message : prev.message,
    };
}