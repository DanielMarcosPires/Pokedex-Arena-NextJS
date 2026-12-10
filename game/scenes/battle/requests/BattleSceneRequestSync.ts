import { BattleSceneTargetSelection } from "../../battle-scene/BattleSceneTargetSelection";
import {
    type SimulatorRequest,
} from "../../../battle/pokemonShowdownSimulator";
import { createInitialChoices } from "../../../battle/turn/requestChoices";

export interface RequestedPokemonEntry {
    ident: string;
    details: string;
    condition: string;
    active: boolean;
}

const NOOP_SYNC: () => void = () => { };

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOwn(record: Record<string, unknown>, key: string): boolean {
    return Object.prototype.hasOwnProperty.call(record, key);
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

    protected prepareSlotsAndTurnPhase(request: SimulatorRequest): void {
        this.pendingChoices = createInitialChoices(request);
        const forced = Boolean(request.forceSwitch?.some(Boolean));
        this.switchOnlyRequest = forced;
        this.forceSwitchSlots = this.pendingChoices.map((choice, slot) =>
            forced && Boolean(request.forceSwitch?.[slot]) && choice === ""
        );
        if (forced) this.turnPhases.beginFinal();
        else if (request.active?.length) this.turnPhases.startTurn();
    }
}
