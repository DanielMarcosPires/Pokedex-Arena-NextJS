import type { BattleCombatant, PartySlotSummary } from "@/game/battle/BattleStats";
import type { SimulatorRequest } from "@/game/battle/pokemonShowdownSimulator";
import { isRequestMemberAvailable } from "./showdownRequestTargets";

type RequestedSidePokemon = NonNullable<
    NonNullable<SimulatorRequest["side"]>["pokemon"]
>;

export interface SwitchMemberOption {
    partyIndex: number;
    name: string;
    spriteUrl: string;
    status: BattleCombatant["status"];
    isActive: boolean;
    fainted: boolean;
    currentHp: number;
    maxHp: number;
    disabled: boolean;
}

function buildRequestIndexMap(
    activePartyIndexByRequest: ReadonlyMap<number, number> | undefined
): Map<number, number> {
    const map = new Map<number, number>();
    if (!activePartyIndexByRequest || typeof activePartyIndexByRequest.entries !== "function") {
        return map;
    }
    for (const [requestIndex, partyIndex] of activePartyIndexByRequest.entries()) {
        map.set(partyIndex, requestIndex);
    }
    return map;
}

function buildSummaryMap(summaryList: readonly PartySlotSummary[]): Map<number, PartySlotSummary> {
    const map = new Map<number, PartySlotSummary>();
    for (const entry of summaryList) {
        if (entry && typeof entry.index === "number") {
            map.set(entry.index, entry);
        }
    }
    return map;
}

function resolveFainted(
    requestedMember: RequestedSidePokemon[number] | undefined,
    summary: PartySlotSummary | undefined,
    member: BattleCombatant
): boolean {
    if (requestedMember) {
        return !isRequestMemberAvailable(requestedMember.condition);
    }
    if (summary) {
        return Boolean(summary.fainted);
    }
    return member.currentHp <= 0;
}

export function buildSwitchOptions(params: {
    ownParty: readonly BattleCombatant[];
    partyRequests: RequestedSidePokemon;
    activePartyIndexByRequest: ReadonlyMap<number, number>;
    ownPartySummary: readonly PartySlotSummary[];
    activePartyIndexes: ReadonlySet<number>;
    usedSwitchIndexes: readonly number[];
    submitting: boolean;
}): SwitchMemberOption[] {
    const safeParty = Array.isArray(params.ownParty) ? params.ownParty : [];
    const safeRequests = Array.isArray(params.partyRequests) ? params.partyRequests : [];
    const safeSummary = Array.isArray(params.ownPartySummary) ? params.ownPartySummary : [];
    const safeUsed = Array.isArray(params.usedSwitchIndexes) ? params.usedSwitchIndexes : [];

    const requestByParty = buildRequestIndexMap(params.activePartyIndexByRequest);
    const summaryByParty = buildSummaryMap(safeSummary);

    return safeParty.map((member, partyIndex) => {
        const requestIndex = requestByParty.get(partyIndex);
        const requestedMember = requestIndex === undefined ? undefined : safeRequests[requestIndex];
        const summary = summaryByParty.get(partyIndex);

        const fainted = resolveFainted(requestedMember, summary, member);
        const isActive =
            Boolean(params.activePartyIndexes?.has(partyIndex)) ||
            Boolean(requestedMember?.active) ||
            Boolean(summary?.isActive);

        const maxHp = Math.max(1, summary?.maxHp ?? member.maxHp);
        const rawHp = summary?.currentHp ?? member.currentHp;
        const currentHp = fainted ? 0 : Math.min(maxHp, Math.max(0, rawHp));

        return {
            partyIndex,
            name: member.name || `Pokémon ${partyIndex + 1}`,
            spriteUrl: member.spriteUrl,
            status: summary?.status ?? member.status,
            isActive,
            fainted,
            currentHp,
            maxHp,
            disabled:
                fainted ||
                isActive ||
                (requestIndex !== undefined && safeUsed.includes(requestIndex)) ||
                params.submitting,
        };
    });
}