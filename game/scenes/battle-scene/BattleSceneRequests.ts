import { BattleSceneRequestSync } from "./BattleSceneRequestSync";
import {
    getBattleMoveForGeneration,
    type SimulatorRequest,
} from "../../battle/pokemonShowdownSimulator";
import { BATTLE_1V1_MUSIC } from "./types";

export class BattleSceneRequests extends BattleSceneRequestSync {
    protected pendingRemoteOwnerChoice: string | null = null;
    protected pendingRemoteOpponentChoice: string | null = null;
    private flushingRemoteChoices = false;

    protected startBattleMusic(): void {
        this.music.playLoop(BATTLE_1V1_MUSIC.src, {
            volume: BATTLE_1V1_MUSIC.volume,
            startAt: BATTLE_1V1_MUSIC.startAt,
            loopStart: BATTLE_1V1_MUSIC.loopStart,
            loopEnd: BATTLE_1V1_MUSIC.loopEnd,
        });
    }

    protected resetSequentialOnlineTurn(): void {
        this.pendingRemoteOwnerChoice = null;
        this.pendingRemoteOpponentChoice = null;
        this.flushingRemoteChoices = false;
    }

    protected handleRemoteOpponentRequest(request: SimulatorRequest): void {
        if (!this.remoteOpponent) return;
        if (request.forceSwitch?.some(Boolean)) {
            this.turnPhases.beginFinal();
            this.emitBattleState();
        }
        this.engine.events.emit("battle:remote-request", request);
    }

    public submitRemoteOpponentChoice(choice: string): void {
        if (!this.remoteOpponent) {
            throw new Error("Esta batalha não possui um oponente remoto.");
        }

        const sanitizedChoice = choice.trim();
        if (!sanitizedChoice) {
            this.handleSimulatorError(new Error("Escolha remota inválida ou vazia."));
            return;
        }

        if (sanitizedChoice.startsWith("team ")) {
            if (!this.simulatorRequest?.teamPreview) {
                return;
            }
            this.phase = "executing";
            this.statusMessage = "A preparar a equipa...";
            this.emitBattleState();
            void this.simulator.chooseOpponent(sanitizedChoice).catch((error: unknown) =>
                this.handleSimulatorError(
                    error instanceof Error ? error : new Error(String(error))
                )
            );
            return;
        }

        const isForceSwitchChoice =
            this.switchOnlyRequest || this.forceSwitchSlots.some(Boolean);

        if (isForceSwitchChoice && !this.pendingRemoteOwnerChoice) {
            if (this.turnPhases.phase === "final") {
                this.turnPhases.completeFinal();
            }
            this.phase = "executing";
            this.statusMessage = "A batalha está a decorrer...";
            this.emitBattleState();
            void this.simulator.chooseOpponent(sanitizedChoice).catch((error: unknown) =>
                this.handleSimulatorError(
                    error instanceof Error ? error : new Error(String(error))
                )
            );
            return;
        }

        this.pendingRemoteOpponentChoice = sanitizedChoice;
        void this.tryFlushRemoteTurnChoices();
    }

    private async tryFlushRemoteTurnChoices(): Promise<void> {
        if (this.flushingRemoteChoices) return;
        if (!this.pendingRemoteOwnerChoice || !this.pendingRemoteOpponentChoice) {
            return;
        }

        this.flushingRemoteChoices = true;
        const ownerChoice = this.pendingRemoteOwnerChoice;
        const opponentChoice = this.pendingRemoteOpponentChoice;
        this.pendingRemoteOwnerChoice = null;
        this.pendingRemoteOpponentChoice = null;

        if (this.turnPhases.phase === "final") {
            this.turnPhases.completeFinal();
        } else {
            this.turnPhases.beginResolution();
        }

        this.phase = "executing";
        this.statusMessage = "A batalha está a decorrer...";
        this.emitBattleState();

        try {
            await this.simulator.choose(ownerChoice);
            await this.simulator.chooseOpponent(opponentChoice);
        } catch (error) {
            const err = error instanceof Error ? error : new Error(String(error));
            if (
                err.message.includes(
                    "Can't switch: You can't switch to an active Pokémon"
                )
            ) {
                this.resetSequentialOnlineTurn();
                this.phase = "choosing";
                this.statusMessage = `O que ${this.choosingPokemon.name} vai fazer?`;
                if (this.simulatorRequest) {
                    this.handleRemoteOpponentRequest(this.simulatorRequest);
                }
                this.emitBattleState();
                return;
            }
            this.handleSimulatorError(err);
        } finally {
            this.flushingRemoteChoices = false;
            if (this.pendingRemoteOwnerChoice && this.pendingRemoteOpponentChoice) {
                void this.tryFlushRemoteTurnChoices();
            }
        }
    }

    selectMove(index: number): void {
        if (this.introTimer > 0 || this.hasPendingMoveAnimations) return;
        if (this.isSlotAlreadyChosen(this.currentRequestSlot)) return;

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
        if (this.introTimer > 0 || this.hasPendingMoveAnimations) return;
        if (this.phase !== "choosing") return;
        this.engine.events.emit("battle:manual-switch-request", undefined);
    }

    switchPlayerPokemon(targetIndex: number): void {
        if (this.introTimer > 0 || this.hasPendingMoveAnimations) return;
        if (this.phase !== "choosing" && this.phase !== "switching") return;
        if (!this.canSwitchToPartyIndex(targetIndex)) return;

        const simulatorSlot = this.resolveHostSimulatorSlotForPartyIndex(targetIndex);
        if (simulatorSlot < 0) return;

        if (this.phase === "switching") {
            if (this.pendingChoices.length === 0) {
                this.pendingChoices = [null];
                this.currentRequestSlot = 0;
            } else if (this.isSlotAlreadyChosen(this.currentRequestSlot)) {
                const nextOpenSlot = this.pendingChoices.findIndex(
                    (choice) => choice === null || choice === undefined
                );
                if (nextOpenSlot < 0) return;
                this.currentRequestSlot = nextOpenSlot;
            }
        } else if (this.isSlotAlreadyChosen(this.currentRequestSlot)) {
            return;
        }

        this.selectedMoveIndex = 0;
        this.queueSimulatorChoice(`switch ${simulatorSlot + 1}`);
    }

    private resolveHostSimulatorSlotForPartyIndex(partyIndex: number): number {
        const sidePokemon = this.simulatorRequest?.side?.pokemon ?? [];
        if (sidePokemon.length === 0) return partyIndex;

        const mappedByPartyIndex = this.mapRequestedPokemonByPartyIndex(sidePokemon);
        const requestedEntry = mappedByPartyIndex.get(partyIndex);
        if (!requestedEntry) return partyIndex;
        if (requestedEntry.active) return -1;

        const slotIndex = sidePokemon.indexOf(requestedEntry);
        return slotIndex >= 0 ? slotIndex : partyIndex;
    }

    protected submitSimulatorChoice(choice: string): void {
        const isTeamPreview = Boolean(this.simulatorRequest?.teamPreview);
        const isHostForceSwitch =
            this.switchOnlyRequest || this.forceSwitchSlots.some(Boolean);

        if (this.switchOnlyRequest) {
            this.switchOnlyRequest = false;
            this.pendingChoices = [];
            this.forceSwitchSlots = [];
        }

        if (this.remoteOpponent && !isTeamPreview) {
            if (isHostForceSwitch && !this.pendingRemoteOpponentChoice) {
                if (this.turnPhases.phase === "final") {
                    this.turnPhases.completeFinal();
                }
                this.phase = "executing";
                this.statusMessage = "A batalha está a decorrer...";
                this.emitBattleState();
                void this.simulator.choose(choice).catch((error: unknown) =>
                    this.handleSimulatorError(
                        error instanceof Error ? error : new Error(String(error))
                    )
                );
                return;
            }

            this.pendingRemoteOwnerChoice = choice;
            if (!this.pendingRemoteOpponentChoice) {
                this.statusMessage = `A aguardar ${this.enemyLabel} escolher...`;
                this.emitBattleState();
                if (this.simulatorRequest) {
                    this.handleRemoteOpponentRequest(this.simulatorRequest);
                }
            }
            void this.tryFlushRemoteTurnChoices();
            return;
        }

        if (this.turnPhases.phase === "final") {
            this.turnPhases.completeFinal();
        } else if (!isTeamPreview) {
            this.turnPhases.beginResolution();
        }

        this.phase = "executing";
        this.statusMessage = isTeamPreview
            ? "A preparar a equipa..."
            : "A batalha está a decorrer...";
        this.emitBattleState();

        void this.simulator.choose(choice).catch((error: unknown) =>
            this.handleSimulatorError(
                error instanceof Error ? error : new Error(String(error))
            )
        );
    }

    protected handleSimulatorError(error: Error): void {
        this.resetSequentialOnlineTurn();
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

        const requestedByPartyIndex = this.mapRequestedPokemonByPartyIndex(
            request.side?.pokemon ?? []
        );

        this.scheduleRequestPokemonSync(request);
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

        this.prepareSlotsAndTurnPhase(request, requestedByPartyIndex);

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
        if (!combatant || !requestedMoves || requestedMoves.length === 0) return;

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

        if (this.isSlotAlreadyChosen(this.currentRequestSlot)) return;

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

    private isSlotAlreadyChosen(slot: number): boolean {
        return (
            this.pendingChoices[slot] !== null &&
            this.pendingChoices[slot] !== undefined
        );
    }

    private canSwitchToPartyIndex(targetIndex: number): boolean {
        if (
            targetIndex < 0 ||
            targetIndex >= this.playerParty.length ||
            this.activePlayerIndexes.includes(targetIndex) ||
            this.pendingPlayerSwitches.some(
                (pendingSwitch) => pendingSwitch.partyIndex === targetIndex
            )
        ) {
            return false;
        }
        const target = this.playerParty[targetIndex];
        return Boolean(target && target.currentHp > 0);
    }
}