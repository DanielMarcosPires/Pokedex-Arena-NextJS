import type { BattleCombatant } from "@/game/battle/BattleStats";
import type { SimulatorRequest } from "@/game/battle/pokemonShowdownSimulator";
import {
    getNickname,
    getRequestedMemberIndex,
} from "./showdownRequestTargets";

type RequestedSidePokemon = NonNullable<
    NonNullable<SimulatorRequest["side"]>["pokemon"]
>;

export function mapRequestPartyIndexes(
    ownParty: readonly BattleCombatant[],
    partyRequests: RequestedSidePokemon,
    playerActiveIndexes: readonly number[]
): Map<number, number> {
    const unused = new Set(ownParty.map((_, index) => index));
    const byRequest = new Map<number, number>();
    const mutableParty = [...ownParty];
    const mutableActive = [...playerActiveIndexes];

    partyRequests.forEach((member, requestIndex) => {
        const partyIndex = getRequestedMemberIndex(
            member,
            mutableParty,
            unused,
            mutableActive
        );
        if (partyIndex === undefined) return;
        byRequest.set(requestIndex, partyIndex);
        unused.delete(partyIndex);
    });

    return byRequest;
}

export function resolveActivePartyIndexes(params: {
    activePartyIndexByRequest: ReadonlyMap<number, number>;
    partyRequests: RequestedSidePokemon;
    playerActiveIndexes: readonly number[];
}): Set<number> {
    const { activePartyIndexByRequest, partyRequests, playerActiveIndexes } = params;
    const activeIndexes = new Set<number>();
    let hasMappedRequestActive = false;

    for (const [requestIndex, partyIndex] of activePartyIndexByRequest.entries()) {
        if (partyRequests[requestIndex]?.active) {
            activeIndexes.add(partyIndex);
            hasMappedRequestActive = true;
        }
    }

    if (!hasMappedRequestActive && partyRequests.length === 0) {
        for (const index of playerActiveIndexes) {
            activeIndexes.add(index);
        }
    }

    return activeIndexes;
}

export function getCurrentActivePokemonName(
    partyRequests: RequestedSidePokemon,
    currentSlot: number
): string {
    if (currentSlot < 0) return "Pokémon";
    const activeMembers = partyRequests.filter((member) => member.active);
    const currentMember = activeMembers[currentSlot];
    if (!currentMember) return "Pokémon";
    return getNickname(currentMember.ident) || "Pokémon";
}
