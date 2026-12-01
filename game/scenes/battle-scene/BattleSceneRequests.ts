import { BattleSceneProtocol } from "./BattleSceneProtocol";
import {
    getBattleMoveForGeneration,
    toMoveId,
    type SimulatorRequest,
} from "../../battle/pokemonShowdownSimulator";
import type { BattleSide } from "../../battle/BattleRenderer";
import { BATTLE_1V1_MUSIC, isFaintedCondition } from "./types";

export class BattleSceneRequests extends BattleSceneProtocol {
    protected startBattleMusic(): void {
        this.music.playLoop(BATTLE_1V1_MUSIC.src, {
            volume: BATTLE_1V1_MUSIC.volume,
            startAt: BATTLE_1V1_MUSIC.startAt,
            loopStart: BATTLE_1V1_MUSIC.loopStart,
            loopEnd: BATTLE_1V1_MUSIC.loopEnd,
        });
    }

    selectMove(index: number): void {
        if (this.introTimer > 0) return;
        if (this.hasPendingMoveAnimations) return;
        if (
            this.pendingChoices[this.currentRequestSlot] !== null &&
            this.pendingChoices[this.currentRequestSlot] !== undefined
        ) {
            return;
        }

        if (this.phase === "targeting") {
            const target = this.targetOptions[index];
            if (!target || this.targetingMoveSlot < 0) return;
            const choice = `move ${this.targetingMoveSlot + 1} ${target.choice}`;
            this.targetOptions = [];
            this.targetingMoveSlot = -1;
            this.queueSimulatorChoice(choice);
            return;
        }

        const availableMoves = this.choosingPokemon.moves;
        if (
            this.phase !== "choosing" ||
            index < 0 ||
            index >= availableMoves.length ||
            availableMoves[index]?.disabled
        ) {
            return;
        }

        this.selectedMoveIndex = index;
        if (this.beginTargetSelection(index)) return;
        this.queueSimulatorChoice(`move ${index + 1}`);
    }

    requestPlayerSwitch(): void {
        if (this.introTimer > 0) return;
        if (this.hasPendingMoveAnimations) return;
        if (this.phase !== "choosing") return;
        this.engine.events.emit("battle:manual-switch-request", undefined);
    }

    switchPlayerPokemon(targetIndex: number): void {
        if (this.introTimer > 0) return;
        if (this.hasPendingMoveAnimations) return;
        if (this.phase !== "choosing" && this.phase !== "switching") return;
        if (
            targetIndex < 0 ||
            targetIndex >= this.playerParty.length ||
            this.activePlayerIndexes.includes(targetIndex) ||
            this.pendingPlayerSwitches.some(
                (pendingSwitch) => pendingSwitch.partyIndex === targetIndex
            )
        ) {
            return;
        }

        const target = this.playerParty[targetIndex];
        if (!target || target.currentHp <= 0) return;

        if (this.phase === "switching") {
            if (this.pendingChoices.length === 0) {
                this.pendingChoices = [null];
                this.currentRequestSlot = 0;
            } else if (
                this.pendingChoices[this.currentRequestSlot] !== null &&
                this.pendingChoices[this.currentRequestSlot] !== undefined
            ) {
                const nextOpenSlot = this.pendingChoices.findIndex(
                    (choice) => choice === null || choice === undefined
                );
                if (nextOpenSlot < 0) return;
                this.currentRequestSlot = nextOpenSlot;
            }
        } else if (
            this.pendingChoices[this.currentRequestSlot] !== null &&
            this.pendingChoices[this.currentRequestSlot] !== undefined
        ) {
            return;
        }

        this.selectedMoveIndex = 0;
        this.queueSimulatorChoice(`switch ${targetIndex + 1}`);
    }

    protected submitSimulatorChoice(choice: string): void {
        if (this.turnPhases.phase === "final") {
            this.turnPhases.completeFinal();
        } else if (!this.simulatorRequest?.teamPreview) {
            this.turnPhases.beginResolution();
        }

        if (this.switchOnlyRequest) {
            this.switchOnlyRequest = false;
            this.pendingChoices = [];
            this.forceSwitchSlots = [];
        }

        this.phase = "executing";
        this.statusMessage = "A batalha está em andamento...";
        this.emitBattleState();
        void this.simulator.choose(choice).catch((error: unknown) =>
            this.handleSimulatorError(
                error instanceof Error ? error : new Error(String(error))
            )
        );
    }

    protected handleSimulatorError(error: Error): void {
        this.phase = "finished";
        this.winnerSide = null;
        this.activeMoveEffect = null;
        this.activeMoveAnimation = null;
        this.moveAnimationQueue = [];
        this.currentProtocolMove = null;
        this.deferredBattleRequest = null;
        this.deferredRequestSync = null;
        this.statusMessage = `Erro na batalha: ${error.message}`;
        this.emitBattleState();
    }

    protected handleSimulatorRequest(request: SimulatorRequest): void {
        this.simulatorRequest = request;
        this.targetOptions = [];
        this.targetingMoveSlot = -1;

        const requestedPokemonList = request.side?.pokemon ?? [];
        const unassignedPartyIndexes = new Set(
            this.playerParty.map((_, index) => index)
        );
        const requestedPokemonByPartyIndex = new Map<
            number,
            (typeof requestedPokemonList)[number]
        >();
        for (const requestedPokemon of requestedPokemonList) {
            const nickname = toMoveId(
                requestedPokemon.ident.slice(requestedPokemon.ident.indexOf(":") + 1)
            );
            const species = toMoveId(requestedPokemon.details.split(",")[0]);
            const matchingIndexes = [...unassignedPartyIndexes].filter((index) => {
                const member = this.playerParty[index];
                return (
                    toMoveId(member.name) === nickname ||
                    toMoveId(member.species ?? member.name) === species
                );
            });
            const matchingActiveIndexes = this.activePlayerIndexes.filter((index) =>
                matchingIndexes.includes(index)
            );
            const matchingBenchIndexes = matchingIndexes.filter(
                (index) => !this.activePlayerIndexes.includes(index)
            );
            const index =
                (requestedPokemon.active
                    ? matchingActiveIndexes[0]
                    : matchingBenchIndexes[0]) ?? matchingIndexes[0];
            if (index === undefined) continue;

            requestedPokemonByPartyIndex.set(index, requestedPokemon);
            unassignedPartyIndexes.delete(index);
        }

        const syncRequestPokemon = () => {
            request.side?.pokemon?.forEach((pokemon) => {
                this.updatePokemonCondition(pokemon.ident, pokemon.condition);
            });
        };

        if (this.hasPendingMoveAnimations) {
            this.deferredRequestSync = syncRequestPokemon;
        } else {
            syncRequestPokemon();
        }

        this.syncPartyTypesForGeneration();

        if (request.teamPreview) {
            const order = this.playerParty
                .map((_, index) => String(index + 1))
                .join("");
            this.submitSimulatorChoice(`team ${order}`);
            return;
        }

        this.applySubmittedSwitches();

        const activeSlotCount = Math.max(
            request.active?.length ?? 0,
            request.forceSwitch?.length ?? 0
        );
        if (activeSlotCount === 0) return;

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
            const requestedPokemon = requestedPokemonByPartyIndex.get(index);
            const isActive =
                requestedPokemon?.active ?? this.activePlayerIndexes.includes(index);
            const isFainted = requestedPokemon
                ? isFaintedCondition(requestedPokemon.condition)
                : pokemon.currentHp <= 0;
            return !isActive && !isFainted ? count + 1 : count;
        }, 0);

        let remainingReplacements = availableReplacements;
        let hasFaintedActive = false;
        for (let slot = 0; slot < activeSlotCount; slot += 1) {
            const activeIndex =
                slot === 1 ? this.activePlayerSecondIndex : this.activePlayerIndex;
            const requestedPokemon =
                activeIndex === null
                    ? undefined
                    : requestedPokemonByPartyIndex.get(activeIndex);
            const needsReplacement =
                this.forceSwitchSlots[slot] ||
                activeIndex === null ||
                isFaintedCondition(requestedPokemon?.condition) ||
                (!requestedPokemon &&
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

        const forcedSwitchSlot = this.pendingChoices.findIndex(
            (choice, slot) => choice === null && this.forceSwitchSlots[slot]
        );

        this.currentRequestSlot =
            forcedSwitchSlot >= 0
                ? forcedSwitchSlot
                : Math.max(0, this.pendingChoices.findIndex((choice) => choice === null));

        this.updateRequestedMoves(this.currentRequestSlot);

        if (this.pendingChoices.every((choice) => choice !== null)) {
            this.submitSimulatorChoice(this.getPendingSimulatorChoice() || "pass");
            return;
        }

        const mustSwitch = this.forceSwitchSlots[this.currentRequestSlot] ?? false;
        const requestPhase = mustSwitch ? "switching" : "choosing";
        this.selectedMoveIndex = 0;
        const requestMessage = mustSwitch
            ? "Escolhe um Pokémon para continuar."
            : `O que ${this.choosingPokemon.name} vai fazer?`;

        if (this.hasPendingMoveAnimations) {
            this.deferredBattleRequest = { phase: requestPhase, message: requestMessage };
            this.phase = "executing";
        } else {
            this.deferredBattleRequest = null;
            this.phase = requestPhase;
            this.setBattleMessage(requestMessage);
        }

        this.emitBattleState();
    }

    protected updateRequestedMoves(slot: number): void {
        const requestedMoves = this.simulatorRequest?.active?.[slot]?.moves;
        const activeIndex =
            slot === 1 && this.activePlayerSecondIndex !== null
                ? this.activePlayerSecondIndex
                : this.activePlayerIndex;
        const combatant = this.playerParty[activeIndex];
        if (!requestedMoves || !combatant) return;
        combatant.moves = requestedMoves.map((move) =>
            getBattleMoveForGeneration(this.ruleset.generation, move)
        );
    }

    protected queueSimulatorChoice(choice: string): void {
        this.targetOptions = [];
        this.targetingMoveSlot = -1;

        if (this.pendingChoices.length <= 1) {
            this.submitSimulatorChoice(choice);
            return;
        }

        if (
            this.pendingChoices[this.currentRequestSlot] !== null &&
            this.pendingChoices[this.currentRequestSlot] !== undefined
        ) {
            return;
        }

        this.pendingChoices[this.currentRequestSlot] = choice;
        const nextSlot = this.pendingChoices.findIndex(
            (pending) => pending === null || pending === undefined
        );

        if (nextSlot < 0) {
            this.submitSimulatorChoice(this.getPendingSimulatorChoice() || "pass");
            return;
        }

        this.currentRequestSlot = nextSlot;
        this.updateRequestedMoves(nextSlot);
        this.selectedMoveIndex = 0;
        const nextMustSwitch = Boolean(this.forceSwitchSlots[nextSlot]);
        this.phase = nextMustSwitch ? "switching" : "choosing";
        this.statusMessage = nextMustSwitch
            ? "Escolhe um Pokémon para substituir o próximo derrotado."
            : `O que ${this.choosingPokemon.name} vai fazer?`;
        this.emitBattleState();

    }

    protected getPendingSimulatorChoice(): string {
        if (this.switchOnlyRequest) {
            return this.pendingChoices
                .filter(
                    (choice, slot): choice is string =>
                        choice !== null &&
                        (this.forceSwitchSlots[slot] ||
                            (choice === "pass" &&
                                this.simulatorRequest?.forceSwitch?.[slot] === true))
                )
                .join(", ");
        }

        return this.pendingChoices
            .filter((choice): choice is string => choice !== null)
            .join(", ");
    }

    protected beginTargetSelection(moveIndex: number): boolean {
        if (
            this.ruleset.format !== "doubles" ||
            (this.simulatorRequest?.active?.length ?? 0) < 2
        ) {
            return false;
        }

        const target = this.simulatorRequest?.active?.[this.currentRequestSlot]
            ?.moves?.[moveIndex]?.target;
        const actorIsPlayer = true;
        const ownSign = actorIsPlayer ? -1 : 1;
        const foeSign = -ownSign;
        const actorLocation = ownSign * (this.currentRequestSlot + 1);
        const allies = this.activePlayerIndexes
            .map((index, slot) => ({ index, slot }))
            .filter(({ index }) => this.playerParty[index]?.currentHp > 0);
        const foes = this.activeEnemyIndexes
            .map((index, slot) => ({ index, slot }))
            .filter(({ index }) => this.enemyParty[index]?.currentHp > 0);

        let targets: Array<{
            loc: number;
            name: string;
            side: BattleSide;
            partyIndex: number;
        }> = [];

        if (target === "normal" || target === "adjacentFoe") {
            targets = foes.map(({ index, slot }) => ({
                loc: foeSign * (slot + 1),
                name: this.enemyParty[index].name,
                side: "enemy",
                partyIndex: index,
            }));
        } else if (target === "any") {
            targets = [
                ...foes.map(({ index, slot }) => ({
                    loc: foeSign * (slot + 1),
                    name: this.enemyParty[index].name,
                    side: "enemy" as const,
                    partyIndex: index,
                })),
                ...allies
                    .filter(({ slot }) => ownSign * (slot + 1) !== actorLocation)
                    .map(({ index, slot }) => ({
                        loc: ownSign * (slot + 1),
                        name: this.playerParty[index].name,
                        side: "player" as const,
                        partyIndex: index,
                    })),
            ];
        } else if (target === "adjacentAlly") {
            targets = allies
                .filter(({ slot }) => ownSign * (slot + 1) !== actorLocation)
                .map(({ index, slot }) => ({
                    loc: ownSign * (slot + 1),
                    name: this.playerParty[index].name,
                    side: "player",
                    partyIndex: index,
                }));
        } else if (target === "adjacentAllyOrSelf") {
            targets = allies.map(({ index, slot }) => ({
                loc: ownSign * (slot + 1),
                name: this.playerParty[index].name,
                side: "player",
                partyIndex: index,
            }));
        } else {
            return false;
        }

        if (targets.length === 0) return false;

        this.targetOptions = targets.map(({ loc, name, side, partyIndex }) => ({
            choice: loc > 0 ? `+${loc}` : String(loc),
            name,
            side,
            partyIndex,
        }));
        this.targetingMoveSlot = moveIndex;
        this.phase = "targeting";
        this.selectedMoveIndex = 0;
        this.statusMessage = `Escolha o alvo para ${this.choosingPokemon.moves[moveIndex].name}.`;
        this.emitBattleState();
        return true;
    }
}