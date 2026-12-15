import { EMPTY_MOVE_EFFECT, type HudState } from "@/components/game/battle-hud/types";
import { getArenaLayout, type BattleSide, type RenderedMoveEffect } from "@/game/battle/BattleRenderer";
import type { Point2D } from "@/game/battle/Moves/MoveEffects";

const ARENA_WIDTH = 800;
const ARENA_HEIGHT = 480;

export function swapSideTimers(
    timers: Record<BattleSide, [number, number]>
): Record<BattleSide, [number, number]> {
    return {
        player: timers.enemy,
        enemy: timers.player,
    };
}

function buildMirroredPairs(): Array<{ from: Point2D; to: Point2D }> {
    const layout = getArenaLayout(ARENA_WIDTH, ARENA_HEIGHT);
    const hostPlayerPositions: Point2D[] = [
        layout.playerPos,
        { x: ARENA_WIDTH * 0.39, y: layout.playerPos.y - 20 },
    ];
    const hostEnemyPositions: Point2D[] = [
        layout.enemyPos,
        { x: ARENA_WIDTH * 0.62, y: layout.enemyPos.y + 42 },
    ];

    return [
        ...hostPlayerPositions.map((from, index) => ({
            from,
            to: hostEnemyPositions[index]!,
        })),
        ...hostEnemyPositions.map((from, index) => ({
            from,
            to: hostPlayerPositions[index]!,
        })),
    ];
}

export function remapMoveEffect(
    effect: RenderedMoveEffect | null
): RenderedMoveEffect | null {
    if (!effect) return null;

    const mirroredPairs = buildMirroredPairs();
    const remapPoint = (point: Point2D): Point2D => {
        let bestPair = mirroredPairs[0]!;
        let bestDistance = Number.POSITIVE_INFINITY;

        for (const pair of mirroredPairs) {
            const dx = point.x - pair.from.x;
            const dy = point.y - pair.from.y;
            const distance = dx * dx + dy * dy;
            if (distance < bestDistance) {
                bestDistance = distance;
                bestPair = pair;
            }
        }

        return { ...bestPair.to };
    };

    return {
        ...effect,
        from: remapPoint(effect.from),
        to: remapPoint(effect.to),
    };
}
// Convert the owner's field once. All downstream controls use player = self.
// The opponent's cursor and move list must never drive local input.
export function guestField(state: HudState): HudState {
    return {
        ...state,
        playerParty: state.enemyParty,
        playerActiveIndexes: state.enemyActiveIndexes,
        playerHp: state.enemyHp,
        playerMaxHp: state.enemyMaxHp,
        enemyParty: state.playerParty,
        enemyActiveIndexes: state.playerActiveIndexes,
        enemyHp: state.playerHp,
        enemyMaxHp: state.playerMaxHp,
        playerStatStages: {},
        enemyTypes: [],
        moves: [],
        selectedMoveIndex: 0,
        shake: swapSideTimers(state.shake),
        attackTimer: swapSideTimers(state.attackTimer),
        activeMoveEffect: remapMoveEffect(state.activeMoveEffect) ?? EMPTY_MOVE_EFFECT,
        winnerSide: state.winnerSide === "player" ? "enemy" : state.winnerSide === "enemy" ? "player" : "none",
    };
}
