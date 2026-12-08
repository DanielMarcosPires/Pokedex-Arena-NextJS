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

const FOE_TARGET_MOVES = new Set(["normal", "any", "adjacentFoe"]);
const ALLY_TARGET_MOVES = new Set(["normal", "any", "adjacentAlly", "adjacentAllyOrSelf"]);

export function normalizeMoveKey(value: string): string {
    return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function getNickname(ident: string): string {
    const separator = ident.indexOf(":");
    if (separator < 0) return ident.trim();
    return ident.slice(separator + 1).trim();
}

export function getRequestedMemberIndex(
    requested: RequestedSidePokemon[number],
    party: BattleCombatant[],
    unusedIndexes: Set<number>,
    activeIndexes: number[]
): number | undefined {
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

export function isRequestMemberAvailable(condition: string): boolean {
    if (condition.includes("fnt")) return false;
    const hpValue = Number.parseFloat(condition.split("/")[0]);
    if (!Number.isFinite(hpValue)) return false;
    return hpValue > 0;
}

export function getTargets(
    moveTarget: string,
    actorSlot: number,
    ownSide: RequestedSidePokemon | undefined,
    ownPartyIndexes: ReadonlyMap<number, number>,
    opponents: PartySlotSummary[],
    opponentActiveIndexes: number[]
): ChoiceTarget[] {
    const targets: ChoiceTarget[] = [];

    if (FOE_TARGET_MOVES.has(moveTarget)) {
        const activeIndexes =
            opponentActiveIndexes.length > 0
                ? opponentActiveIndexes
                : opponents.filter((member) => member.isActive).map((member) => member.index);

        activeIndexes.forEach((partyIndex, position) => {
            const member = opponents.find((entry) => entry.index === partyIndex);
            if (!member || member.fainted) return;
            targets.push({
                name: member.name,
                choice: position + 1,
                label: member.name,
                side: "enemy",
                partyIndex,
            });
        });
    }

    if (ALLY_TARGET_MOVES.has(moveTarget)) {
        const activeAllies = (ownSide ?? [])
            .map((member, requestIndex) => ({ member, requestIndex }))
            .filter(({ member }) => member.active);

        activeAllies.forEach(({ member, requestIndex }, slot) => {
            const isActor = slot === actorSlot;
            if (!isRequestMemberAvailable(member.condition)) return;
            if (isActor && moveTarget !== "adjacentAllyOrSelf") return;
            const nickname = getNickname(member.ident);
            targets.push({
                name: nickname,
                choice: -(slot + 1),
                label: isActor ? `${nickname} (você)` : nickname,
                side: "player",
                partyIndex: ownPartyIndexes.get(requestIndex) ?? slot,
            });
        });
    }

    return targets;
}