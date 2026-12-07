import { BattleSceneTargetSelection } from "../../battle-scene/BattleSceneTargetSelection";
import {
    type SimulatorRequest,
} from "../../../battle/pokemonShowdownSimulator";
import { isFaintedCondition } from "../../battle-scene/types";

export interface RequestedPokemonEntry {
    ident: string;
    details: string;
    condition: string;
    active: boolean;
}

const NOOP_SYNC: () => void = () => { };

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

function containsNumber(list: readonly number[], target: number): boolean {
    return list.includes(target);
}

function anyBooleanTrue(list: readonly boolean[]): boolean {
    return list.some(Boolean);
}

export abstract class BattleSceneRequestSync extends BattleSceneTargetSelection {
    protected mapRequestedPokemonByPartyIndex(
        requestedPokemonList: RequestedPokemonEntry[]
    ): Map<number, RequestedPokemonEntry> {
        const result = new Map<number, RequestedPokemonEntry>();
        const ambiguous = new Set<number>();
        for (const entry of requestedPokemonList) {
            const index = this.resolvePartyIndexFromRequestEntry(entry);
            if (index < 0 || ambiguous.has(index)) continue;
            if (result.has(index)) {
                result.delete(index);
                ambiguous.add(index);
            } else {
                result.set(index, entry);
            }
        }
        return result;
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
            for (const [index, pokemon] of this.mapRequestedPokemonByPartyIndex(sidePokemon)) {
                this.updateCondition(this.playerParty[index], pokemon.condition);
            }
        };

        if (this.hasPendingMoveAnimations) {
            this.deferredRequestSync = syncRequestPokemon;
            this.hasDeferredRequestSync = true;
            return;
        }

        this.deferredRequestSync = NOOP_SYNC;
        this.hasDeferredRequestSync = false;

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

            const isActive =
                containsNumber(currentActives, index) ||
                (hasRequested && Boolean(requested.active));
            const pokemonHp = readFiniteNum(pokemon.currentHp, 0);
            const isFainted =
                pokemonHp <= 0 ||
                (hasRequested &&
                    isFaintedCondition(readNonEmptyStr(requested.condition, "")));

            if (!isActive && !isFainted) {
                availableReplacements += 1;
            }
        }

        let remainingReplacements = availableReplacements;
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

        if (anyForced || anySlotForced) {
            this.turnPhases.beginFinal();
        } else if (activeCount > 0) {
            this.turnPhases.startTurn();
        }
    }
}