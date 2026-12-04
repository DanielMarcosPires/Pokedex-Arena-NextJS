import type { BattleMove, StatBoostTarget } from "@/game/battle/BattleRules";
import type { BattleSide, RenderedMoveEffect } from "@/game/battle/BattleRenderer";
import type { BattleTurnPhase } from "@/game/battle/TurnPhases";
import type { PartySlotSummary } from "@/game/scenes/BattleScene";

export type HudPhase =
    | "choosing"
    | "targeting"
    | "executing"
    | "switching"
    | "finished";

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
    shake: Record<BattleSide, [number, number]>;
    attackTimer: Record<BattleSide, [number, number]>;
    activeMoveEffect: RenderedMoveEffect | null;
    introTimer: number;
    victoryElapsed: number;
    winnerSide: BattleSide | null;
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
    shake: { player: [0, 0], enemy: [0, 0] },
    attackTimer: { player: [0, 0], enemy: [0, 0] },
    activeMoveEffect: null,
    introTimer: 0,
    victoryElapsed: 0,
    winnerSide: null,
    message: "",
};