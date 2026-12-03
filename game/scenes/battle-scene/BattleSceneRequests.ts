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
    private manualSwitchActive = false;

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
        this.manualSwitchActive = false;
    }

    protected handleRemoteOpponentRequest(request: SimulatorRequest): void {
        if (!this.remoteOpponent) return;
        this.engine.events.emit("battle:remote-request", request);
    }

    private needsForcedSwitch(request: SimulatorRequest | null): boolean {
        return (
            Boolean(request?.forceSwitch?.some(Boolean)) ||
            (this.choosingPokemon?.currentHp ?? 0) <= 0
        );
    }

    protected canOpenSwitchModal(forced: boolean): boolean {
        if (this.phase === "finished" || this.hasPendingMoveAnimations) {
            return false;
        }
        if (forced) {
            return true;
        }
        return this.phase === "choosing";
    }

    private advanceTurnPhaseBeforeExec(isTeamPreview: boolean): void {
        if (isTeamPreview) return;
        if (this.turnPhases.phase === "final") {
            this.turnPhases.startTurn();
        } else if (this.turnPhases.phase === "initial") {
            this.turnPhases.beginResolution();
        }
    }

    public submitRemoteOpponentChoice(choice: string): void {
        if (!this.remoteOpponent) {
            throw new Error("Esta batalha não possui um oponente remoto.");
        }

        const sanitized = choice.trim();

        if (!sanitized) {
            this.handleSimulatorError(new Error("Escolha remota inválida ou vazia."));
            return;
        }

        if (sanitized.startsWith("team ")) {
            if (!this.simulatorRequest?.teamPreview) return;
            this.phase = "executing";
            this.statusMessage = "A preparar a equipa...";
            this.emitBattleState();
            void this.simulator.chooseOpponent(sanitized).catch((err: unknown) =>
                this.handleSimulatorError(err instanceof Error ? err : new Error(String(err)))
            );
            return;
        }

        const isSwitchCommand = sanitized.startsWith("switch ");
        const hostHasForceSwitch = Boolean(this.simulatorRequest?.forceSwitch?.some(Boolean));

        if (
            isSwitchCommand &&
            (hostHasForceSwitch ||
                this.turnPhases.phase === "final" ||
                this.turnPhases.phase === "resolution")
        ) {
            this.advanceTurnPhaseBeforeExec(false);
            this.phase = "executing";
            this.statusMessage = "A batalha está a decorrer...";
            this.emitBattleState();
            void this.simulator.chooseOpponent(sanitized).catch((err: unknown) =>
                this.handleSimulatorError(err instanceof Error ? err : new Error(String(err)))
            );
            return;
        }

        this.pendingRemoteOpponentChoice = sanitized;
        void this.tryFlushRemoteTurnChoices();
    }

    private async tryFlushRemoteTurnChoices(): Promise<void> {
        if (this.flushingRemoteChoices) return;

        const hostWaiting = this.pendingChoices.some((c) => c === null || c === undefined);
        const ownerChoice = this.pendingRemoteOwnerChoice;
        const opponentChoice = this.pendingRemoteOpponentChoice;

        const hasForceSwitch = Boolean(this.simulatorRequest?.forceSwitch?.some(Boolean));
        const readyToFlush =
            Boolean(ownerChoice && opponentChoice) ||
            (!hostWaiting && Boolean(ownerChoice || opponentChoice)) ||
            (hasForceSwitch && Boolean(ownerChoice || opponentChoice));

        if (!readyToFlush) return;

        this.flushingRemoteChoices = true;
        this.pendingRemoteOwnerChoice = null;
        this.pendingRemoteOpponentChoice = null;

        this.advanceTurnPhaseBeforeExec(false);
        this.phase = "executing";
        this.statusMessage = "A batalha está a decorrer...";
        this.emitBattleState();

        try {
            if (ownerChoice) await this.simulator.choose(ownerChoice);
            if (opponentChoice) await this.simulator.chooseOpponent(opponentChoice);
        } catch (error) {
            const err = error instanceof Error ? error : new Error(String(error));
            if (err.message.includes("Can't switch: You can't switch to an active Pokémon")) {
                this.resetSequentialOnlineTurn();
                this.phase = "choosing";
                this.statusMessage = `O que ${this.choosingPokemon.name} vai fazer?`;
                if (this.simulatorRequest) this.handleRemoteOpponentRequest(this.simulatorRequest);
                this.emitBattleState();
                return;
            }
            this.handleSimulatorError(err);
        } finally {
            this.flushingRemoteChoices = false;
            if (this.pendingRemoteOwnerChoice || this.pendingRemoteOpponentChoice) {
                void this.tryFlushRemoteTurnChoices();
            }
        }
    }

    selectMove(index: number): void {
        if (this.introTimer > 0 || this.hasPendingMoveAnimations) return;

        if (this.needsForcedSwitch(this.simulatorRequest)) {
            this.phase = "switching";
            this.statusMessage = `Escolhe quem entra no lugar de ${this.choosingPokemon.name}.`;
            this.emitBattleState();
            return;
        }

        if (this.isSlotAlreadyChosen(this.currentRequestSlot)) return;

        if (this.phase === "targeting") {
            const target = this.targetOptions[index];
            if (!target || this.targetingMoveSlot < 0) return;
            this.targetOptions = [];
            this.targetingMoveSlot = -1;
            this.queueSimulatorChoice(`move ${this.targetingMoveSlot + 1} ${target.choice}`);
            return;
        }

        const moves = this.choosingPokemon.moves;
        if (this.phase !== "choosing" || index < 0 || index >= moves.length || moves[index]?.disabled) {
            return;
        }

        this.selectedMoveIndex = index;
        if (!this.beginTargetSelection(index)) {
            this.queueSimulatorChoice(`move ${index + 1}`);
        }
    }

    requestPlayerSwitch(): void {
        if (this.introTimer > 0 || this.hasPendingMoveAnimations || !this.canOpenSwitchModal(false)) {
            return;
        }
        this.manualSwitchActive = true;
        this.phase = "switching";
        this.statusMessage = `Escolhe quem entra no lugar de ${this.choosingPokemon.name}.`;
        this.emitBattleState();
        this.engine.events.emit("battle:manual-switch-request", undefined);
    }

    cancelPlayerSwitch(): void {
        if (!this.manualSwitchActive) return;
        this.manualSwitchActive = false;
        this.phase = "choosing";
        this.statusMessage = `O que ${this.choosingPokemon.name} vai fazer?`;
        this.emitBattleState();
    }

    switchPlayerPokemon(targetIndex: number): void {
        if (this.introTimer > 0 || this.hasPendingMoveAnimations) return;
        if ((this.phase !== "choosing" && this.phase !== "switching") || !this.canSwitchToPartyIndex(targetIndex)) {
            return;
        }

        const simSlot = this.resolveHostSimulatorSlotForPartyIndex(targetIndex);
        if (simSlot < 0) return;

        const isForcedKoSwitch =
            (this.phase === "switching" && !this.manualSwitchActive) ||
            this.needsForcedSwitch(this.simulatorRequest);
        this.manualSwitchActive = false;
        this.selectedMoveIndex = 0;

        if (isForcedKoSwitch) {
            this.advanceTurnPhaseBeforeExec(false);
            this.phase = "executing";
            this.statusMessage = "A batalha está a decorrer...";
            this.emitBattleState();
            void this.simulator.choose(`switch ${simSlot + 1}`).catch((err: unknown) =>
                this.handleSimulatorError(err instanceof Error ? err : new Error(String(err)))
            );
            return;
        }

        if (this.phase === "switching") {
            if (this.pendingChoices.length === 0) {
                this.pendingChoices = [null];
                this.currentRequestSlot = 0;
            } else if (this.isSlotAlreadyChosen(this.currentRequestSlot)) {
                const nextOpen = this.pendingChoices.findIndex((c) => c === null || c === undefined);
                if (nextOpen < 0) return;
                this.currentRequestSlot = nextOpen;
            }
        } else if (this.isSlotAlreadyChosen(this.currentRequestSlot)) {
            return;
        }

        this.queueSimulatorChoice(`switch ${simSlot + 1}`);
    }

    private resolveHostSimulatorSlotForPartyIndex(partyIndex: number): number {
        const sidePokemon = this.simulatorRequest?.side?.pokemon ?? [];
        if (sidePokemon.length === 0) return partyIndex;
        const entry = this.mapRequestedPokemonByPartyIndex(sidePokemon).get(partyIndex);
        if (!entry) return partyIndex;
        if (entry.active) return -1;
        const idx = sidePokemon.indexOf(entry);
        return idx >= 0 ? idx : partyIndex;
    }

    protected submitSimulatorChoice(choice: string): void {
        const isTeamPreview = Boolean(this.simulatorRequest?.teamPreview);
        this.manualSwitchActive = false;

        if (this.remoteOpponent && !isTeamPreview) {
            this.pendingRemoteOwnerChoice = choice;
            const hasForceSwitch = Boolean(this.simulatorRequest?.forceSwitch?.some(Boolean));
            if (!hasForceSwitch && !this.pendingRemoteOpponentChoice) {
                this.statusMessage = `A aguardar ${this.enemyLabel} escolher...`;
                this.emitBattleState();
                if (this.simulatorRequest) this.handleRemoteOpponentRequest(this.simulatorRequest);
            }
            void this.tryFlushRemoteTurnChoices();
            return;
        }

        this.advanceTurnPhaseBeforeExec(isTeamPreview);
        this.phase = "executing";
        this.statusMessage = isTeamPreview ? "A preparar a equipa..." : "A batalha está a decorrer...";
        this.emitBattleState();

        void this.simulator.choose(choice).catch((err: unknown) =>
            this.handleSimulatorError(err instanceof Error ? err : new Error(String(err)))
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
        this.manualSwitchActive = false;

        const requestedByPartyIndex = this.mapRequestedPokemonByPartyIndex(request.side?.pokemon ?? []);
        this.scheduleRequestPokemonSync(request);
        this.syncPartyTypesForGeneration();

        if (request.teamPreview) {
            const order = this.playerParty.map((_, i) => String(i + 1)).join("");
            this.submitSimulatorChoice(`team ${order}`);
            return;
        }

        this.applySubmittedSwitches();

        const activeSlotCount = request.active?.length ?? 0;
        const forceSwitchFlags = request.forceSwitch ?? [];
        if (activeSlotCount === 0 && !forceSwitchFlags.some(Boolean)) return;

        if (activeSlotCount > 0) {
            this.prepareSlotsAndTurnPhase(request, requestedByPartyIndex);
        } else {
            this.pendingChoices = Array.from({ length: Math.max(1, forceSwitchFlags.length) }, (_, i) =>
                forceSwitchFlags[i] ? null : "pass"
            );
        }

        this.currentRequestSlot = Math.max(0, this.pendingChoices.findIndex((c) => c === null));
        this.updateRequestedMoves(this.currentRequestSlot);

        if (this.pendingChoices.every((c) => c !== null)) {
            this.submitSimulatorChoice(this.getPendingSimulatorChoice() || "pass");
            return;
        }

        const forced = this.needsForcedSwitch(request);
        if (!forced && this.turnPhases.phase === "final") {
            this.turnPhases.startTurn();
        }

        const nextPhase = forced && this.canOpenSwitchModal(true) ? "switching" : forced ? "switching" : "choosing";
        const nextMsg = forced
            ? `Escolhe quem entra no lugar de ${this.choosingPokemon.name}.`
            : `O que ${this.choosingPokemon.name} vai fazer?`;

        this.selectedMoveIndex = 0;

        if (this.hasPendingMoveAnimations) {
            this.deferredBattleRequest = { phase: nextPhase, message: nextMsg };
            this.phase = "executing";
        } else {
            this.deferredBattleRequest = null;
            this.phase = nextPhase;
            this.setBattleMessage(nextMsg);
            if (this.remoteOpponent && !forced) {
                this.handleRemoteOpponentRequest(request);
            }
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
        if (!combatant || !requestedMoves?.length) return;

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
        const nextSlot = this.pendingChoices.findIndex((c) => c === null || c === undefined);

        if (nextSlot < 0) {
            this.submitSimulatorChoice(this.getPendingSimulatorChoice() || "pass");
            return;
        }

        this.currentRequestSlot = nextSlot;
        this.updateRequestedMoves(nextSlot);
        this.selectedMoveIndex = 0;
        const forced = this.needsForcedSwitch(this.simulatorRequest);
        this.phase = forced ? "switching" : "choosing";
        this.statusMessage = forced
            ? "Escolhe um Pokémon para substituir o próximo derrotado."
            : `O que ${this.choosingPokemon.name} vai fazer?`;
        this.emitBattleState();
    }

    protected getPendingSimulatorChoice(): string {
        return this.pendingChoices.filter((c): c is string => c !== null).join(", ");
    }

    private isSlotAlreadyChosen(slot: number): boolean {
        return this.pendingChoices[slot] !== null && this.pendingChoices[slot] !== undefined;
    }

    private canSwitchToPartyIndex(targetIndex: number): boolean {
        if (
            targetIndex < 0 ||
            targetIndex >= this.playerParty.length ||
            this.activePlayerIndexes.includes(targetIndex) ||
            this.pendingPlayerSwitches.some((s) => s.partyIndex === targetIndex)
        ) {
            return false;
        }
        const target = this.playerParty[targetIndex];
        return Boolean(target && target.currentHp > 0);
    }
}