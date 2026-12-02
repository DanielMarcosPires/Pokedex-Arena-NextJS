import type { BattleMove, StatBoostTarget } from "@/game/battle/BattleRules";
import type {
    BattleSide,
    RenderedMoveEffect,
} from "@/game/battle/BattleRenderer";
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

export { toFrontSpriteUrl } from "@/game/battle/spriteUtils";

function isTimerPair(value: unknown): value is [number, number] {
    return (
        Array.isArray(value) &&
        value.length === 2 &&
        value.every(
            (entry) => typeof entry === "number" && Number.isFinite(entry)
        )
    );
}

function mergeSideTimers(
    payload: unknown,
    previous: Record<BattleSide, [number, number]>
): Record<BattleSide, [number, number]> {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        return previous;
    }

    const data = payload as Partial<Record<BattleSide, unknown>>;
    const mergePair = (side: BattleSide): [number, number] => {
        const pair = data[side];
        if (!isTimerPair(pair)) return previous[side];
        return [Math.max(0, pair[0]), Math.max(0, pair[1])];
    };

    return { player: mergePair("player"), enemy: mergePair("enemy") };
}

function isRenderedMoveEffect(value: unknown): value is RenderedMoveEffect {
    if (!value || typeof value !== "object") return false;
    const effect = value as Partial<RenderedMoveEffect>;
    const isPoint = (point: unknown) =>
        Boolean(
            point &&
                typeof point === "object" &&
                "x" in point &&
                "y" in point &&
                typeof point.x === "number" &&
                Number.isFinite(point.x) &&
                typeof point.y === "number" &&
                Number.isFinite(point.y)
        );

    return (
        typeof effect.moveName === "string" &&
        typeof effect.moveType === "string" &&
        isPoint(effect.from) &&
        isPoint(effect.to) &&
        typeof effect.elapsed === "number" &&
        Number.isFinite(effect.elapsed) &&
        typeof effect.duration === "number" &&
        Number.isFinite(effect.duration) &&
        effect.duration >= 0
    );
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
        shake: mergeSideTimers(data.shake, prev.shake),
        attackTimer: mergeSideTimers(data.attackTimer, prev.attackTimer),
        activeMoveEffect:
            data.activeMoveEffect === null
                ? null
                : isRenderedMoveEffect(data.activeMoveEffect)
                  ? data.activeMoveEffect
                  : prev.activeMoveEffect,
        introTimer:
            typeof data.introTimer === "number" && Number.isFinite(data.introTimer)
                ? Math.max(0, data.introTimer)
                : prev.introTimer,
        victoryElapsed:
            typeof data.victoryElapsed === "number" &&
            Number.isFinite(data.victoryElapsed)
                ? Math.max(0, data.victoryElapsed)
                : prev.victoryElapsed,
        winnerSide:
            data.winnerSide === "player" || data.winnerSide === "enemy"
                ? data.winnerSide
                : data.winnerSide === null
                  ? null
                  : prev.winnerSide,
        enemyTypes: Array.isArray(data.enemyTypes) ? data.enemyTypes : prev.enemyTypes,
        message: typeof data.message === "string" ? data.message : prev.message,
    };
}