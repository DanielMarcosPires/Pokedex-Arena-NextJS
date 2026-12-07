import type { BattleRenderState, BattleSide } from "@/game/battle/BattleRenderer";
import { toFrontSpriteUrl } from "@/game/battle/spriteUtils";
import type { BattleStageParticipants } from "../BattleStageView";

export type VisualTimers = Pick<
    BattleRenderState,
    "shake" | "attackTimer" | "activeMoveEffect" | "introTimer" | "victoryElapsed"
>;

export interface SpriteEntry {
    key: string;
    src: string;
    crossOrigin: string;
}

type ActiveMoveEffectType = NonNullable<BattleRenderState["activeMoveEffect"]>;

const EMPTY_MOVE_EFFECT: ActiveMoveEffectType = {
    moveName: "",
    moveType: "normal",
    moveCategory: "physical",
    boostStat: "attack",
    from: { x: 0, y: 0 },
    to: { x: 0, y: 0 },
    elapsed: 0,
    duration: 0,
};

function hasActiveMoveEffect(
    effect: BattleRenderState["activeMoveEffect"]
): effect is ActiveMoveEffectType {
    if (typeof effect !== "object" || effect === null) {
        return false;
    }
    return effect.duration > 0;
}

function readFiniteNumber(value: unknown, fallback: number): number {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function clonePairTuple(pair: readonly [number, number]): [number, number] {
    return [readFiniteNumber(pair[0], 0), readFiniteNumber(pair[1], 0)];
}

export function cloneVisualTimers(state: BattleRenderState): VisualTimers {
    const clonedEffect: ActiveMoveEffectType = hasActiveMoveEffect(
        state.activeMoveEffect
    )
        ? {
              ...state.activeMoveEffect,
              from: {
                  x: readFiniteNumber(state.activeMoveEffect.from.x, 0),
                  y: readFiniteNumber(state.activeMoveEffect.from.y, 0),
              },
              to: {
                  x: readFiniteNumber(state.activeMoveEffect.to.x, 0),
                  y: readFiniteNumber(state.activeMoveEffect.to.y, 0),
              },
          }
        : {
              ...EMPTY_MOVE_EFFECT,
              from: { ...EMPTY_MOVE_EFFECT.from },
              to: { ...EMPTY_MOVE_EFFECT.to },
          };

    return {
        shake: {
            player: clonePairTuple(state.shake.player),
            enemy: clonePairTuple(state.shake.enemy),
        },
        attackTimer: {
            player: clonePairTuple(state.attackTimer.player),
            enemy: clonePairTuple(state.attackTimer.enemy),
        },
        activeMoveEffect: clonedEffect,
        introTimer: readFiniteNumber(state.introTimer, 0),
        victoryElapsed: readFiniteNumber(state.victoryElapsed, 0),
    };
}

function stepSideTimers(timers: VisualTimers, side: BattleSide, delta: number): void {
    const current = timers.shake[side];
    timers.shake[side] = [
        Math.max(0, current[0] - delta),
        Math.max(0, current[1] - delta),
    ];

    const currentAttack = timers.attackTimer[side];
    timers.attackTimer[side] = [
        Math.max(0, currentAttack[0] - delta),
        Math.max(0, currentAttack[1] - delta),
    ];
}

export function stepVisualTimers(timers: VisualTimers, delta: number): void {
    stepSideTimers(timers, "player", delta);
    stepSideTimers(timers, "enemy", delta);

    if (hasActiveMoveEffect(timers.activeMoveEffect)) {
        const nextElapsed = timers.activeMoveEffect.elapsed + delta;
        if (nextElapsed >= timers.activeMoveEffect.duration) {
            timers.activeMoveEffect = {
                ...EMPTY_MOVE_EFFECT,
                from: { ...EMPTY_MOVE_EFFECT.from },
                to: { ...EMPTY_MOVE_EFFECT.to },
            };
        } else {
            timers.activeMoveEffect.elapsed = nextElapsed;
        }
    }

    timers.introTimer = Math.max(0, readFiniteNumber(timers.introTimer, 0) - delta);
}

export function buildSpriteEntries(
    participants: BattleStageParticipants
): SpriteEntry[] {
    const { ownParty, enemyParty } = participants;
    const entries: SpriteEntry[] = [];

    for (let index = 0; index < ownParty.length; index += 1) {
        const member = ownParty[index];
        const src = member.spriteUrl.trim();
        if (src.length > 0) {
            entries.push({
                key: `player_${index}`,
                src,
                crossOrigin: "anonymous",
            });
        }
    }

    for (let index = 0; index < enemyParty.length; index += 1) {
        const member = enemyParty[index];
        const src = toFrontSpriteUrl(member.spriteUrl).trim();
        if (src.length > 0) {
            entries.push({
                key: `enemy_${index}`,
                src,
                crossOrigin: "anonymous",
            });
        }
    }

    if (ownParty.length > 0 && ownParty[0].spriteUrl.trim().length > 0) {
        entries.push({
            key: "vignette_player_leader",
            src: ownParty[0].spriteUrl.trim(),
            crossOrigin: "anonymous",
        });
    }

    if (enemyParty.length > 0) {
        const enemyLeaderSrc = toFrontSpriteUrl(enemyParty[0].spriteUrl).trim();
        if (enemyLeaderSrc.length > 0) {
            entries.push({
                key: "vignette_enemy_leader",
                src: enemyLeaderSrc,
                crossOrigin: "anonymous",
            });
        }
    }

    return entries;
}