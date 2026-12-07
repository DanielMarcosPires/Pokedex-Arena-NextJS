import type { BattleMove } from "../../../battle/BattleRules";
import type { BattleCombatant } from "../../../battle/BattleStats";
import type { BattleSide, RenderedMoveEffect } from "../../../battle/BattleRenderer";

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
    impactBoundaries?: number[];
    multiHit?: boolean;
    nextImpactAt?: number;
    effectStartedForImpact?: number;
}

export interface DeferredBattleRequest {
    phase: "choosing" | "switching";
    message: string;
    slot: 0 | 1;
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
    loopEnd: 0,
};

export function buildPokeballSlots(
    party: BattleCombatant[],
    activeIndex: number | number[]
): CanvasPokeballState[] {
    const activeList = Array.isArray(activeIndex) ? activeIndex : [activeIndex];
    const activeIndexes = new Set<number>();
    for (let i = 0; i < activeList.length; i += 1) {
        activeIndexes.add(activeList[i]);
    }

    const slots: CanvasPokeballState[] = [];
    for (let index = 0; index < MAX_PARTY_SLOTS; index += 1) {
        if (index >= party.length) {
            slots.push("empty");
            continue;
        }
        const member = party[index];
        if (member.currentHp <= 0) {
            slots.push("fainted");
            continue;
        }
        slots.push(activeIndexes.has(index) ? "active" : "available");
    }
    return slots;
}

export function isFaintedCondition(condition: string): boolean {
    const normalized = condition.trim().toLowerCase();
    if (normalized.length === 0) return false;
    if (normalized.includes("fnt")) return true;
    const parts = normalized.split(/[\/\s]/);
    const firstToken = parts.length > 0 ? parts[0] : "";
    if (firstToken.length === 0) return false;
    const hp = Number(firstToken);
    return !Number.isNaN(hp) && hp <= 0;
}

export function getLeaderArtworkSrc(leader: BattleCombatant): string {
    const rawId = String(leader.id).trim();
    if (/^\d+$/.test(rawId)) {
        return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${rawId}.png`;
    }
    return leader.spriteUrl.trim();
}