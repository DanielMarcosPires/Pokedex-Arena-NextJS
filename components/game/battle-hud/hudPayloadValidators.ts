import type { BattleSide, RenderedMoveEffect } from "@/game/battle/BattleRenderer";
import type { PartySlotSummary } from "@/game/scenes/BattleScene";

function isFiniteNumber(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value);
}

function isPoint(value: unknown): value is { x: number; y: number } {
    if (!value || typeof value !== "object") return false;
    const pt = value as { x?: unknown; y?: unknown };
    return isFiniteNumber(pt.x) && isFiniteNumber(pt.y);
}

export function isTimerPair(value: unknown): value is [number, number] {
    if (!Array.isArray(value) || value.length !== 2) return false;
    return isFiniteNumber(value[0]) && isFiniteNumber(value[1]);
}

export function mergeSideTimers(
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

    return {
        player: mergePair("player"),
        enemy: mergePair("enemy"),
    };
}

export function isRenderedMoveEffect(value: unknown): value is RenderedMoveEffect {
    if (!value || typeof value !== "object") return false;
    const effect = value as Partial<RenderedMoveEffect>;

    if (typeof effect.moveName !== "string" || typeof effect.moveType !== "string") {
        return false;
    }
    if (!isPoint(effect.from) || !isPoint(effect.to)) {
        return false;
    }
    if (!isFiniteNumber(effect.elapsed) || !isFiniteNumber(effect.duration)) {
        return false;
    }
    return effect.duration >= 0;
}

function readSlotHp(slot: unknown): number {
    if (!slot || typeof slot !== "object") return 0;
    const record = slot as { currentHp?: unknown; hp?: unknown };
    if (isFiniteNumber(record.currentHp)) return record.currentHp;
    if (isFiniteNumber(record.hp)) return record.hp;
    return 0;
}

export function hasAlivePartySlot(party: PartySlotSummary[]): boolean {
    return party.some((slot) => readSlotHp(slot) > 0);
}