import type { BattleTerrain } from "@/game/battle/animations/effects/TerrainEffects";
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
    currentTurn: number;
    activeTerrain: BattleTerrain;
    terrainElapsed: number;
    terrainRemainingTurns: number;
    isDoubles: boolean;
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
    activeMoveEffect: RenderedMoveEffect;
    introTimer: number;
    victoryElapsed: number;
    winnerSide: BattleSide;
    message: string;
}

export const EMPTY_MOVE_EFFECT: RenderedMoveEffect = {
    moveName: "",
    moveType: "",
    from: { x: 0, y: 0 },
    to: { x: 0, y: 0 },
    elapsed: 0,
    duration: 0,
    moveCategory: "status",
    boostStat: "attack"
};

export const INITIAL_HUD: HudState = {
    currentTurn: 0,
    activeTerrain: "none",
    terrainElapsed: 0,
    terrainRemainingTurns: 0,
    isDoubles: false,
    phase: "choosing",
    turnPhase: "initial",
    moves: [],
    selectedMoveIndex: -1,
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
    activeMoveEffect: EMPTY_MOVE_EFFECT,
    introTimer: 0,
    victoryElapsed: 0,
    winnerSide: "player",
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

function samePair(a: [number, number], b: [number, number]): boolean {
    return a[0] === b[0] && a[1] === b[1];
}

function sameStringArray(a: readonly string[], b: readonly string[]): boolean {
    return a.length === b.length && a.every((item, index) => item === b[index]);
}

function sameNumberArray(a: readonly number[], b: readonly number[]): boolean {
    return a.length === b.length && a.every((item, index) => item === b[index]);
}

function sameMoveEffect(a: RenderedMoveEffect, b: RenderedMoveEffect): boolean {
    if (a === b) return true;
    return (
        a.moveName === b.moveName &&
        a.moveType === b.moveType &&
        a.elapsed === b.elapsed &&
        a.duration === b.duration &&
        a.from.x === b.from.x &&
        a.from.y === b.from.y &&
        a.to.x === b.to.x &&
        a.to.y === b.to.y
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
        const nextPair: [number, number] = [
            Math.max(0, pair[0]),
            Math.max(0, pair[1]),
        ];
        return samePair(previous[side], nextPair) ? previous[side] : nextPair;
    };

    const nextPlayer = mergePair("player");
    const nextEnemy = mergePair("enemy");

    if (
        samePair(previous.player, nextPlayer) &&
        samePair(previous.enemy, nextEnemy)
    ) {
        return previous;
    }

    return { player: nextPlayer, enemy: nextEnemy };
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

function hasAlivePartySlot(party: PartySlotSummary[]): boolean {
    return party.some((slot) => {
        if (!slot || typeof slot !== "object") return false;
        const record = slot as unknown as Record<string, unknown>;
        const hp =
            typeof record.currentHp === "number"
                ? record.currentHp
                : typeof record.hp === "number"
                  ? record.hp
                  : 0;
        return Number.isFinite(hp) && hp > 0;
    });
}

function reconcileWinnerSide(
    phase: HudPhase,
    candidateWinner: BattleSide,
    playerParty: PartySlotSummary[],
    enemyParty: PartySlotSummary[]
): BattleSide {
    if (phase !== "finished") {
        return candidateWinner;
    }

    const playerAlive = hasAlivePartySlot(playerParty);
    const enemyAlive = hasAlivePartySlot(enemyParty);

    if (!playerAlive && enemyAlive) return "enemy";
    if (!enemyAlive && playerAlive) return "player";

    return candidateWinner;
}

export function mergeHudState(prev: HudState, payload: unknown): HudState {
    if (!payload || typeof payload !== "object") return prev;
    const data = payload as Partial<HudState>;

    const nonnegative = (value: unknown, fallback: number) => typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : fallback;
    const currentTurn = nonnegative(data.currentTurn, prev.currentTurn);
    const terrainElapsed = nonnegative(data.terrainElapsed, prev.terrainElapsed);
    const terrainRemainingTurns = nonnegative(data.terrainRemainingTurns, prev.terrainRemainingTurns);
    const activeTerrain = data.activeTerrain && (["none", "grassy", "electric", "misty", "psychic"] as const).includes(data.activeTerrain) ? data.activeTerrain : prev.activeTerrain;

    const nextIsDoubles =
        typeof data.isDoubles === "boolean" ? data.isDoubles : prev.isDoubles;
    const nextPhase = data.phase ?? prev.phase;
    const nextTurnPhase = data.turnPhase ?? prev.turnPhase;
    const nextMoves = Array.isArray(data.moves) ? data.moves : prev.moves;
    const nextSelectedMoveIndex =
        typeof data.selectedMoveIndex === "number"
            ? data.selectedMoveIndex
            : prev.selectedMoveIndex;
    const nextPlayerHp =
        typeof data.playerHp === "number" ? data.playerHp : prev.playerHp;
    const nextPlayerMaxHp =
        typeof data.playerMaxHp === "number"
            ? data.playerMaxHp
            : prev.playerMaxHp;
    const nextPlayerStatStages =
        data.playerStatStages && typeof data.playerStatStages === "object"
            ? data.playerStatStages
            : prev.playerStatStages;
    const nextEnemyHp =
        typeof data.enemyHp === "number" ? data.enemyHp : prev.enemyHp;
    const nextEnemyMaxHp =
        typeof data.enemyMaxHp === "number"
            ? data.enemyMaxHp
            : prev.enemyMaxHp;
    const nextPlayerParty = Array.isArray(data.playerParty)
        ? data.playerParty
        : prev.playerParty;
    const nextEnemyParty = Array.isArray(data.enemyParty)
        ? data.enemyParty
        : prev.enemyParty;
    const nextPlayerActiveIndexes = Array.isArray(data.playerActiveIndexes)
        ? data.playerActiveIndexes
        : prev.playerActiveIndexes;
    const nextEnemyActiveIndexes = Array.isArray(data.enemyActiveIndexes)
        ? data.enemyActiveIndexes
        : prev.enemyActiveIndexes;
    const nextShake = mergeSideTimers(data.shake, prev.shake);
    const nextAttackTimer = mergeSideTimers(data.attackTimer, prev.attackTimer);
    const nextActiveMoveEffect = isRenderedMoveEffect(data.activeMoveEffect)
        ? data.activeMoveEffect
        : EMPTY_MOVE_EFFECT;
    const nextIntroTimer =
        typeof data.introTimer === "number" && Number.isFinite(data.introTimer)
            ? Math.max(0, data.introTimer)
            : prev.introTimer;
    const nextVictoryElapsed =
        typeof data.victoryElapsed === "number" &&
        Number.isFinite(data.victoryElapsed)
            ? Math.max(0, data.victoryElapsed)
            : prev.victoryElapsed;
    const rawWinnerSide =
        data.winnerSide === "player" || data.winnerSide === "enemy"
            ? data.winnerSide
            : prev.winnerSide;
    const nextWinnerSide = reconcileWinnerSide(
        nextPhase,
        rawWinnerSide,
        nextPlayerParty,
        nextEnemyParty
    );
    const nextEnemyTypes = Array.isArray(data.enemyTypes)
        ? data.enemyTypes
        : prev.enemyTypes;
    const nextMessage =
        typeof data.message === "string" ? data.message : prev.message;

    if (
        prev.currentTurn === currentTurn &&
        prev.activeTerrain === activeTerrain &&
        prev.terrainElapsed === terrainElapsed &&
        prev.terrainRemainingTurns === terrainRemainingTurns &&
        prev.isDoubles === nextIsDoubles &&
        prev.phase === nextPhase &&
        prev.turnPhase === nextTurnPhase &&
        prev.moves === nextMoves &&
        prev.selectedMoveIndex === nextSelectedMoveIndex &&
        prev.playerHp === nextPlayerHp &&
        prev.playerMaxHp === nextPlayerMaxHp &&
        prev.playerStatStages === nextPlayerStatStages &&
        prev.enemyHp === nextEnemyHp &&
        prev.enemyMaxHp === nextEnemyMaxHp &&
        prev.playerParty === nextPlayerParty &&
        prev.enemyParty === nextEnemyParty &&
        sameNumberArray(prev.playerActiveIndexes, nextPlayerActiveIndexes) &&
        sameNumberArray(prev.enemyActiveIndexes, nextEnemyActiveIndexes) &&
        prev.shake === nextShake &&
        prev.attackTimer === nextAttackTimer &&
        sameMoveEffect(prev.activeMoveEffect, nextActiveMoveEffect) &&
        prev.introTimer === nextIntroTimer &&
        prev.victoryElapsed === nextVictoryElapsed &&
        prev.winnerSide === nextWinnerSide &&
        sameStringArray(prev.enemyTypes, nextEnemyTypes) &&
        prev.message === nextMessage
    ) {
        return prev;
    }

    return {
        currentTurn,
        activeTerrain,
        terrainElapsed,
        terrainRemainingTurns,
        isDoubles: nextIsDoubles,
        phase: nextPhase,
        turnPhase: nextTurnPhase,
        moves: nextMoves,
        selectedMoveIndex: nextSelectedMoveIndex,
        playerHp: nextPlayerHp,
        playerMaxHp: nextPlayerMaxHp,
        playerStatStages: nextPlayerStatStages,
        enemyHp: nextEnemyHp,
        enemyMaxHp: nextEnemyMaxHp,
        playerParty: nextPlayerParty,
        enemyParty: nextEnemyParty,
        playerActiveIndexes: nextPlayerActiveIndexes,
        enemyActiveIndexes: nextEnemyActiveIndexes,
        shake: nextShake,
        attackTimer: nextAttackTimer,
        activeMoveEffect: nextActiveMoveEffect,
        introTimer: nextIntroTimer,
        victoryElapsed: nextVictoryElapsed,
        winnerSide: nextWinnerSide,
        enemyTypes: nextEnemyTypes,
        message: nextMessage,
    };
}