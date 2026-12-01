import type { BattleStep } from "../battle/queue/TurnQueue";
import type { BattleSide, RenderedMoveEffect } from "../battle/BattleRenderer";
import type { BattleCombatant } from "../battle/BattleStats";
import type { BattleMove } from "../battle/BattleRules";
import type { Point2D } from "../battle/Moves/MoveEffects";

function getStepArenaLayout(width: number, height: number): {
    playerPos: Point2D;
    enemyPos: Point2D;
} {
    const hudHeight = 96;
    const arenaHeight = height - hudHeight;
    return {
        playerPos: { x: 150, y: arenaHeight - 72 },
        enemyPos: { x: width - 165, y: 126 },
    };
}

export interface AttackStepContext {
    getCombatant: (side: BattleSide) => BattleCombatant | undefined;
    setStatusMessage: (msg: string) => void;
    setAttackTimer: (side: BattleSide, duration: number) => void;
    setActiveMoveEffect: (effect: RenderedMoveEffect | null) => void;
    onStartMove?: (
        actorSide: BattleSide,
        attacker: BattleCombatant,
        move: BattleMove
    ) => void;
    onApplyResult: (
        defenderSide: BattleSide,
        attacker: BattleCombatant,
        defender: BattleCombatant,
        move: BattleMove,
        defenderLabel: string
    ) => void;
    emitState: () => void;
}

export function createReturnToChoosingStep(
    getPhase: () => string,
    getPlayerName: () => string | undefined,
    setChoosingPhase: (msg: string) => void,
    emitState: () => void
): BattleStep {
    return {
        duration: 0.2,
        execute: () => {
            const phase = getPhase();
            if (phase !== "finished" && phase !== "switching") {
                const name = getPlayerName() ?? "Pokémon";
                setChoosingPhase(`O que ${name} vai fazer?`);
                emitState();
            }
        },
    };
}

export function createAttackSteps(
    actorSide: BattleSide,
    move: BattleMove,
    ctx: AttackStepContext
): BattleStep[] {
    const defenderSide: BattleSide = actorSide === "player" ? "enemy" : "player";
    const hasSelfStatChange = Boolean(move.selfBoost || move.selfBoosts?.length);
    const isPureStatusMove = move.category === "status" && !hasSelfStatChange;

    return [
        {
            duration: isPureStatusMove ? 0.45 : 0.75,
            execute: () => {
                const attacker = ctx.getCombatant(actorSide);
                if (!attacker || attacker.currentHp <= 0) return;

                const canvas = document.querySelector("canvas");
                const { playerPos, enemyPos } = getStepArenaLayout(
                    canvas?.width ?? 800,
                    canvas?.height ?? 450
                );

                const actorPos = actorSide === "player" ? playerPos : enemyPos;
                const targetPos = actorSide === "player" ? enemyPos : playerPos;

                if (!isPureStatusMove) {
                    if (move.category !== "status") {
                        ctx.setAttackTimer(actorSide, 0.28);
                    }

                    ctx.setActiveMoveEffect({
                        moveName: move.name,
                        moveType: move.type,
                        moveCategory: move.category,
                        boostStat: move.selfBoost?.stat ?? move.selfBoosts?.[0]?.stat,
                        from: actorPos,
                        to: move.category === "status" ? actorPos : targetPos,
                        elapsed: 0,
                        duration: 0.55,
                    });
                } else {
                    ctx.setActiveMoveEffect(null);
                }

                ctx.onStartMove?.(actorSide, attacker, move);
                ctx.setStatusMessage(`${attacker.name} usou ${move.name}!`);
                ctx.emitState();
            },
        },
        {
            duration: isPureStatusMove ? 0.65 : 1.05,
            execute: () => {
                const attacker = ctx.getCombatant(actorSide);
                const defender = ctx.getCombatant(defenderSide);
                if (
                    !attacker ||
                    attacker.currentHp <= 0 ||
                    !defender ||
                    defender.currentHp <= 0
                ) {
                    return;
                }

                const defenderLabel =
                    actorSide === "player" ? `${defender.name} inimigo` : defender.name;
                ctx.onApplyResult(defenderSide, attacker, defender, move, defenderLabel);
            },
        },
    ];
}