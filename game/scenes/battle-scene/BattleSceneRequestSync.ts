import { BattleSceneTargetSelection } from "./BattleSceneTargetSelection";
import {
    toMoveId,
    type SimulatorRequest,
} from "../../battle/pokemonShowdownSimulator";
import { isFaintedCondition } from "./types";

export interface RequestedPokemonEntry {
    ident: string;
    details: string;
    condition: string;
    active: boolean;
}

const NOOP_SYNC: () => void = () => {};

const EMPTY_REQUESTED_ENTRY: RequestedPokemonEntry = {
    ident: "",
    details: "",
    condition: "",
    active: false,
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOwn(record: Record<string, unknown>, key: string): boolean {
    return Object.prototype.hasOwnProperty.call(record, key);
}

function readFiniteNum(value: unknown, fallback: number): number {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function readNonEmptyStr(value: unknown, fallback: string): string {
    if (typeof value !== "string") {
        return fallback;
    }
    const clean = value.trim();
    return clean.length > 0 ? clean : fallback;
}

function resolveMemberSpecies(species: string, fallbackName: string): string {
    const trimmed = readNonEmptyStr(species, "");
    return trimmed.length > 0 ? trimmed : readNonEmptyStr(fallbackName, "");
}

function containsNumber(list: readonly number[], target: number): boolean {
    for (let i = 0; i < list.length; i += 1) {
        if (list[i] === target) {
            return true;
        }
    }
    return false;
}

function anyBooleanTrue(list: readonly boolean[]): boolean {
    for (let i = 0; i < list.length; i += 1) {
        if (Boolean(list[i])) {
            return true;
        }
    }
    return false;
}

export abstract class BattleSceneRequestSync extends BattleSceneTargetSelection {
    protected mapRequestedPokemonByPartyIndex(
        requestedPokemonList: RequestedPokemonEntry[]
    ): Map<number, RequestedPokemonEntry> {
        const unassignedIndexes = new Set<number>();
        for (let i = 0; i < this.playerParty.length; i += 1) {
            unassignedIndexes.add(i);
        }

        const byPartyIndex = new Map<number, RequestedPokemonEntry>();
        const safeRequestedList = Array.isArray(requestedPokemonList)
            ? requestedPokemonList
            : [];
        const currentActives = this.activePlayerIndexes;

        for (let i = 0; i < safeRequestedList.length; i += 1) {
            const requestedPokemon = safeRequestedList[i];
            const safeIdent = readNonEmptyStr(requestedPokemon.ident, "");
            const colonIndex = safeIdent.indexOf(":");
            const rawNick =
                colonIndex >= 0 ? safeIdent.slice(colonIndex + 1) : safeIdent;
            const nickname = toMoveId(rawNick);
            const safeDetails = readNonEmptyStr(requestedPokemon.details, "");
            const rawSpecies = safeDetails.split(",")[0];
            const species = toMoveId(rawSpecies);
            const isRequestedActive = Boolean(requestedPokemon.active);

            const matchingIndexes: number[] = [];
            unassignedIndexes.forEach((index) => {
                if (index < 0 || index >= this.playerParty.length) return;
                const member = this.playerParty[index];
                const memberSpecies = resolveMemberSpecies(member.species, member.name);
                if (
                    toMoveId(readNonEmptyStr(member.name, "")) === nickname ||
                    toMoveId(memberSpecies) === species
                ) {
                    matchingIndexes.push(index);
                }
            });

            const matchingActive: number[] = [];
            const matchingBench: number[] = [];
            for (let mIdx = 0; mIdx < matchingIndexes.length; mIdx += 1) {
                const candidateIndex = matchingIndexes[mIdx];
                if (containsNumber(currentActives, candidateIndex)) {
                    matchingActive.push(candidateIndex);
                } else {
                    matchingBench.push(candidateIndex);
                }
            }

            let partyIndex = -1;
            if (isRequestedActive && matchingActive.length > 0) {
                partyIndex = matchingActive[0];
            } else if (!isRequestedActive && matchingBench.length > 0) {
                partyIndex = matchingBench[0];
            } else if (matchingIndexes.length > 0) {
                partyIndex = matchingIndexes[0];
            }

            if (partyIndex < 0) continue;
            byPartyIndex.set(partyIndex, requestedPokemon);
            unassignedIndexes.delete(partyIndex);
        }

        return byPartyIndex;
    }

    protected scheduleRequestPokemonSync(request: SimulatorRequest): void {
        const sidePokemon: RequestedPokemonEntry[] =
            isRecord(request) &&
            hasOwn(request, "side") &&
            isRecord(request.side) &&
            hasOwn(request.side, "pokemon") &&
            Array.isArray(request.side.pokemon)
                ? (request.side.pokemon as RequestedPokemonEntry[])
                : [];

        const syncRequestPokemon = () => {
            for (let i = 0; i < sidePokemon.length; i += 1) {
                const pokemon = sidePokemon[i];
                this.updatePokemonCondition(
                    readNonEmptyStr(pokemon.ident, ""),
                    readNonEmptyStr(pokemon.condition, "")
                );
            }
        };

        if (this.hasPendingMoveAnimations) {
            this.deferredRequestSync = syncRequestPokemon;
            return;
        }

        this.deferredRequestSync = NOOP_SYNC;
        syncRequestPokemon();
    }

    protected prepareSlotsAndTurnPhase(
        request: SimulatorRequest,
        requestedByPartyIndex: ReadonlyMap<number, RequestedPokemonEntry>
    ): void {
        const activeList =
            isRecord(request) &&
            hasOwn(request, "active") &&
            Array.isArray(request.active)
                ? request.active
                : [];
        const forceSwitchList =
            isRecord(request) &&
            hasOwn(request, "forceSwitch") &&
            Array.isArray(request.forceSwitch)
                ? request.forceSwitch
                : [];
        const activeCount = activeList.length;
        const activeSlotCount = Math.max(activeCount, forceSwitchList.length);

        this.switchOnlyRequest = forceSwitchList.length > 0 && activeCount === 0;

        const nextChoices: string[] = [];
        const nextForceSwitch: boolean[] = [];

        for (let slot = 0; slot < activeSlotCount; slot += 1) {
            const forced =
                slot < forceSwitchList.length && Boolean(forceSwitchList[slot]);
            nextChoices.push(this.switchOnlyRequest && !forced ? "pass" : "");
            nextForceSwitch.push(forced);
        }

        this.pendingChoices = nextChoices;
        this.forceSwitchSlots = nextForceSwitch;

        const currentActives = this.activePlayerIndexes;
        let availableReplacements = 0;

        for (let index = 0; index < this.playerParty.length; index += 1) {
            const pokemon = this.playerParty[index];
            const hasRequested = requestedByPartyIndex.has(index);
            const rawRequested = hasRequested
                ? requestedByPartyIndex.get(index)
                : EMPTY_REQUESTED_ENTRY;
            const requested = isRecord(rawRequested)
                ? (rawRequested as unknown as RequestedPokemonEntry)
                : EMPTY_REQUESTED_ENTRY;

            const isActive = hasRequested
                ? Boolean(requested.active)
                : containsNumber(currentActives, index);
            const pokemonHp = readFiniteNum(pokemon.currentHp, 0);
            const isFainted = hasRequested
                ? isFaintedCondition(readNonEmptyStr(requested.condition, ""))
                : pokemonHp <= 0;

            if (!isActive && !isFainted) {
                availableReplacements += 1;
            }
        }

        let remainingReplacements = availableReplacements;
        let hasFaintedActive = false;
        const rawSecondIndex = readFiniteNum(this.activePlayerSecondIndex, -1);

        for (let slot = 0; slot < activeSlotCount; slot += 1) {
            const activeIndex =
                slot === 1
                    ? rawSecondIndex >= 0
                        ? rawSecondIndex
                        : -1
                    : readFiniteNum(this.activePlayerIndex, 0);

            const hasValidIndex =
                activeIndex >= 0 && activeIndex < this.playerParty.length;
            const hasRequested =
                hasValidIndex && requestedByPartyIndex.has(activeIndex);
            const rawRequested = hasRequested
                ? requestedByPartyIndex.get(activeIndex)
                : EMPTY_REQUESTED_ENTRY;
            const requested = isRecord(rawRequested)
                ? (rawRequested as unknown as RequestedPokemonEntry)
                : EMPTY_REQUESTED_ENTRY;

            const isForcedSlot =
                slot < this.forceSwitchSlots.length &&
                Boolean(this.forceSwitchSlots[slot]);
            const requestedFainted = hasRequested
                ? isFaintedCondition(readNonEmptyStr(requested.condition, ""))
                : false;

            let fallbackFainted = false;
            if (!hasRequested) {
                if (hasValidIndex) {
                    fallbackFainted =
                        readFiniteNum(this.playerParty[activeIndex].currentHp, 0) <= 0;
                } else {
                    fallbackFainted = true;
                }
            }

            const needsReplacement =
                isForcedSlot ||
                !hasValidIndex ||
                requestedFainted ||
                fallbackFainted;

            if (!needsReplacement) continue;
            hasFaintedActive = true;

            if (remainingReplacements > 0) {
                this.forceSwitchSlots[slot] = true;
                this.pendingChoices[slot] = "";
                remainingReplacements -= 1;
            } else {
                this.pendingChoices[slot] = "pass";
                this.forceSwitchSlots[slot] = false;
            }
        }

        const anyForced = anyBooleanTrue(forceSwitchList);
        const anySlotForced = anyBooleanTrue(this.forceSwitchSlots);

        if (anyForced || hasFaintedActive || anySlotForced) {
            this.turnPhases.beginFinal();
        } else if (activeCount > 0) {
            this.turnPhases.startTurn();
        }
    }
}