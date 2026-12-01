import type { BattleMove } from "../../battle/BattleRules";
import type { BattleCombatant } from "../../battle/BattleStats";
import type { BattleSide, RenderedMoveEffect } from "../../battle/BattleRenderer";

export type BattlePhase = "choosing" | "targeting" | "executing" | "switching" | "finished";
export type CanvasPokeballState = "available" | "active" | "fainted" | "empty";

export interface QueuedMoveAnimation {
    actorSide: BattleSide;
    actorSlot: 0 | 1;
    move: BattleMove;
    effect: RenderedMoveEffect;
    message: string;
    afterAnimation: Array<() => void>;
    completed: boolean;
    damageResolved: boolean;
    nextDamageEffectiveness: number;
    elapsed: number;
    resolveAt: number;
    totalDuration: number;
}

export interface DeferredBattleRequest {
    phase: "choosing" | "switching";
    message: string;
    slot?: 0 | 1;
}

export const MAX_PARTY_SLOTS = 6;
export const INTRO_VIGNETTE_DURATION = 2;

export const BATTLE_1V1_MUSIC = {
    src: "/audio/Battle_1v1.mp3",
    volume: 0.35,
    startAt: 0,
    loopStart: 13,
    loopEnd: 102,
};
export const VICTORY_MUSIC = {
    src: "/audio/Trainer Victory.m4a",
    volume: 0.15,
    loopStart: 0,
    loopEnd: undefined as number | undefined,
};

export function buildPokeballSlots(
    party: BattleCombatant[],
    activeIndex: number | number[]
): CanvasPokeballState[] {
    const activeIndexes = new Set(
        Array.isArray(activeIndex) ? activeIndex : [activeIndex]
    );
    return Array.from({ length: MAX_PARTY_SLOTS }, (_, index) => {
        const member = party[index];
        if (!member) return "empty";
        if (member.currentHp <= 0) return "fainted";
        return activeIndexes.has(index) ? "active" : "available";
    });
}

export function isFaintedCondition(condition?: string): boolean {
    if (!condition) return false;
    const normalized = condition.trim().toLowerCase();
    if (normalized.includes("fnt")) return true;
    const firstToken = normalized.split(/[\/\s]/)[0];
    const hp = Number(firstToken);
    return firstToken !== "" && !Number.isNaN(hp) && hp <= 0;
}

export function getLeaderArtworkSrc(leader?: BattleCombatant): string {
    if (!leader) return "";
    const anyLeader = leader as BattleCombatant & { id?: string | number; serialId?: string | number };
    const rawId = String(anyLeader.id ?? anyLeader.serialId ?? "").trim();
    if (/^\d+$/.test(rawId)) {
        return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${rawId}.png`;
    }
    return leader.spriteUrl || "";
}