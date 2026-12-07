import type { BattleCombatant, PartySlotSummary } from "@/game/battle/BattleStats";
import { MAX_PARTY_SIZE } from "@/game/battle/BattleStats";
import type { CanvasPokeballState } from "@/game/scenes/BattleScene";

export function summaryFallbackAlive(
    partySummary: PartySlotSummary[],
    index: number,
    member: BattleCombatant | undefined
): boolean {
    const summary = partySummary.find((entry) => entry.index === index);
    if (summary) return !summary.fainted;
    if (!member) return false;
    return member.currentHp > 0;
}

export function getRenderedCombatant(
    party: BattleCombatant[],
    partySummary: PartySlotSummary[],
    partyIndex: number
): BattleCombatant | undefined {
    const combatant = party[partyIndex];
    if (!combatant) return undefined;

    const summary = partySummary.find((member) => member.index === partyIndex);
    if (!summary) return combatant;

    return {
        ...combatant,
        currentHp: summary.currentHp,
        maxHp: summary.maxHp,
        status: summary.status,
    };
}

export function getPokeballSlots(
    party: PartySlotSummary[],
    activeIndexes: number[]
): CanvasPokeballState[] {
    return Array.from({ length: MAX_PARTY_SIZE }, (_, index) => {
        const member = party.find((entry) => entry.index === index);
        if (!member) return "empty";
        if (member.fainted) return "fainted";
        if (activeIndexes.includes(index)) return "active";
        return "available";
    });
}

export function getHpBarColor(currentHp: number, maxHp: number): string {
    const safeMax = Math.max(1, maxHp);
    const ratio = Math.max(0, Math.min(1, currentHp / safeMax));
    if (ratio > 0.5) return "bg-emerald-500";
    if (ratio > 0.2) return "bg-amber-400";
    return "bg-rose-500";
}