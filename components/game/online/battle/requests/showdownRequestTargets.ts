import { getNickname, originalPartyIndex } from "../../../../../game/battle/turn/partyIdentity.ts";
import { resolveTargets, type ActiveSlot } from "../../../../../game/battle/turn/targetSlots.ts";
import { isRequestMemberAvailable } from "../../../../../game/battle/turn/requestChoices.ts";
export { getNickname, isRequestMemberAvailable };
import type { BattleCombatant, PartySlotSummary } from "@/game/battle/BattleStats";
import type { SimulatorRequest } from "@/game/battle/pokemonShowdownSimulator";

export interface ChoiceTarget {
    name: string;
    choice: number;
    label: string;
    side: "player" | "enemy";
    partyIndex: number;
}

type RequestedSidePokemon = NonNullable<
    NonNullable<SimulatorRequest["side"]>["pokemon"]
>;

export function normalizeMoveKey(value: string): string {
    return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function getRequestedMemberIndex(
    requested: RequestedSidePokemon[number],
    party: BattleCombatant[],
    unusedIndexes: Set<number>,
    activeIndexes: number[]
): number | undefined {
    const original = originalPartyIndex(requested.ident, party.length);
    if (original !== undefined) return unusedIndexes.has(original) ? original : undefined;
    const nickname = getNickname(requested.ident).toLowerCase();
    const species = requested.details.split(",")[0].trim().toLowerCase();

    const matches = [...unusedIndexes].filter((index) => {
        const member = party[index];
        if (!member) return false;
        const memberSpecies = (member.species ?? member.name).toLowerCase();
        return member.name.toLowerCase() === nickname || memberSpecies === species;
    });

    const activeMatch = matches.find((index) => activeIndexes.includes(index));
    const benchMatch = matches.find((index) => !activeIndexes.includes(index));

    if (requested.active) {
        return activeMatch ?? matches[0];
    }
    return benchMatch ?? matches[0];
}

export function getTargets(
    moveTarget: string,
    actorSlot: number,
    ownSide: RequestedSidePokemon | undefined,
    ownPartyIndexes: ReadonlyMap<number, number>,
    opponents: PartySlotSummary[],
    opponentActiveIndexes: number[]
): ChoiceTarget[] {
    const foes: ActiveSlot[] = [];
    const activeIndexes = opponentActiveIndexes.length > 0 ? opponentActiveIndexes :
        opponents.filter(member => member.isActive).map(member => member.index);
    activeIndexes.forEach((partyIndex, slot) => {
        const member = opponents.find(entry => entry.index === partyIndex);
        if (member && !member.fainted) foes.push({ slot, partyIndex, name: member.name });
    });

    const allies: ActiveSlot[] = [];
    let slot = 0;
    ownSide?.forEach((member, index) => {
        if (!member.active) return;
        if (isRequestMemberAvailable(member.condition)) {
            allies.push({ slot, partyIndex: ownPartyIndexes.get(index) ?? slot, name: getNickname(member.ident) });
        }
        slot++;
    });
    return resolveTargets(moveTarget, actorSlot, allies, foes);
}
