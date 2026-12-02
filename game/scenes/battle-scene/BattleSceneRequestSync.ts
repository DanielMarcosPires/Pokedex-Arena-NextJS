import { BattleSceneTargetSelection } from "./BattleSceneTargetSelection";
import {
    toMoveId,
    type SimulatorRequest,
} from "../../battle/pokemonShowdownSimulator";
import { isFaintedCondition } from "./types";

type RequestedPokemonEntry = NonNullable<
    NonNullable<SimulatorRequest["side"]>["pokemon"]
>[number];

export abstract class BattleSceneRequestSync extends BattleSceneTargetSelection {
    protected mapRequestedPokemonByPartyIndex(
        requestedPokemonList: RequestedPokemonEntry[]
    ): Map<number, RequestedPokemonEntry> {
        const unassignedIndexes = new Set(this.playerParty.map((_, index) => index));
        const byPartyIndex = new Map<number, RequestedPokemonEntry>();

        for (const requestedPokemon of requestedPokemonList) {
            const nickname = toMoveId(
                requestedPokemon.ident.slice(requestedPokemon.ident.indexOf(":") + 1)
            );
            const species = toMoveId(requestedPokemon.details.split(",")[0]);

            const matchingIndexes = [...unassignedIndexes].filter((index) => {
                const member = this.playerParty[index];
                return (
                    toMoveId(member.name) === nickname ||
                    toMoveId(member.species ?? member.name) === species
                );
            });

            const matchingActive = this.activePlayerIndexes.filter((index) =>
                matchingIndexes.includes(index)
            );
            const matchingBench = matchingIndexes.filter(
                (index) => !this.activePlayerIndexes.includes(index)
            );

            const partyIndex =
                (requestedPokemon.active ? matchingActive[0] : matchingBench[0]) ??
                matchingIndexes[0];

            if (partyIndex === undefined) continue;
            byPartyIndex.set(partyIndex, requestedPokemon);
            unassignedIndexes.delete(partyIndex);
        }

        return byPartyIndex;
    }

    protected scheduleRequestPokemonSync(request: SimulatorRequest): void {
        const syncRequestPokemon = () => {
            request.side?.pokemon?.forEach((pokemon) => {
                this.updatePokemonCondition(pokemon.ident, pokemon.condition);
            });
        };

        if (this.hasPendingMoveAnimations) {
            this.deferredRequestSync = syncRequestPokemon;
            return;
        }

        this.deferredRequestSync = null;
        syncRequestPokemon();
    }

    protected prepareSlotsAndTurnPhase(
        request: SimulatorRequest,
        requestedByPartyIndex: ReadonlyMap<number, RequestedPokemonEntry>
    ): void {
        const activeSlotCount = Math.max(
            request.active?.length ?? 0,
            request.forceSwitch?.length ?? 0
        );

        this.switchOnlyRequest =
            request.forceSwitch !== undefined && !request.active?.length;

        this.pendingChoices = Array.from({ length: activeSlotCount }, (_, slot) =>
            this.switchOnlyRequest && !request.forceSwitch?.[slot] ? "pass" : null
        );

        this.forceSwitchSlots = Array.from(
            { length: activeSlotCount },
            (_, slot) => Boolean(request.forceSwitch?.[slot])
        );

        const availableReplacements = this.playerParty.reduce((count, pokemon, index) => {
            const requested = requestedByPartyIndex.get(index);
            const isActive =
                requested?.active ?? this.activePlayerIndexes.includes(index);
            const isFainted = requested
                ? isFaintedCondition(requested.condition)
                : pokemon.currentHp <= 0;
            return !isActive && !isFainted ? count + 1 : count;
        }, 0);

        let remainingReplacements = availableReplacements;
        let hasFaintedActive = false;

        for (let slot = 0; slot < activeSlotCount; slot += 1) {
            const activeIndex =
                slot === 1 ? this.activePlayerSecondIndex : this.activePlayerIndex;
            const requested =
                activeIndex === null
                    ? undefined
                    : requestedByPartyIndex.get(activeIndex);

            const needsReplacement =
                this.forceSwitchSlots[slot] ||
                activeIndex === null ||
                isFaintedCondition(requested?.condition) ||
                (!requested &&
                    (this.playerParty[activeIndex]?.currentHp ?? 0) <= 0);

            if (!needsReplacement) continue;
            hasFaintedActive = true;

            if (remainingReplacements > 0) {
                this.forceSwitchSlots[slot] = true;
                this.pendingChoices[slot] = null;
                remainingReplacements -= 1;
            } else {
                this.pendingChoices[slot] = "pass";
                this.forceSwitchSlots[slot] = false;
            }
        }

        if (
            request.forceSwitch?.some(Boolean) ||
            hasFaintedActive ||
            this.forceSwitchSlots.some(Boolean)
        ) {
            this.turnPhases.beginFinal();
        } else if (request.active?.length) {
            this.turnPhases.beginInitial();
        }
    }
}