import { battlePrompts } from "../../../battle/turn/battlePrompts";
import { availableSwitches, formatChoicesPayload, getRequestKind, hasCompleteChoices } from "../../../battle/turn/requestChoices";
import { ONLINE_BATTLE_MUSIC } from "../../../battle/audio/onlineBattleMusic";
import { BattleSceneRequestSync } from "./BattleSceneRequestSync";
import {
    getBattleMoveForGeneration,
    type SimulatorRequest,
} from "../../../battle/pokemonShowdownSimulator";
import { BATTLE_1V1_MUSIC } from "../../battle-scene/types";
import type { BattleMove } from "../../../battle/BattleRules";

interface CombatantHpLike {
    currentHp: number;
    hp: number;
    name: string;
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

function toErrorInstance(err: unknown): Error {
    if (err instanceof Error) return err;
    const text = readNonEmptyStr(err, "");
    return new Error(text.length > 0 ? text : "Erro desconhecido no simulador.");
}

function findFirstEmptyIndex(list: readonly string[]): number {
    return list.findIndex((choice) => readNonEmptyStr(choice, "").length === 0);
}

function isInvalidSwitchError(error: Error): boolean {
    return error.message.includes("Can't switch: You can't switch to an active Pokémon");
}

export class BattleSceneRequests extends BattleSceneRequestSync {
    protected pendingRemoteOwnerChoice = "";
    private remoteRequestSequence = 0;
    private remoteRequestPayload: SimulatorRequest | null = null;
    private acceptedRemoteRequest = -1;
    private publishedRemoteRequest = -1;

    protected startBattleMusic(): void {
        if (typeof this.music.stop === "function") {
            this.music.stop();
        }
        const track = this.remoteOpponent ? ONLINE_BATTLE_MUSIC : BATTLE_1V1_MUSIC;
        this.music.playLoop(track.src, track);
    }

    protected resetSequentialOnlineTurn(): void {
        this.pendingRemoteOwnerChoice = "";
        this.remoteRequestPayload = null;
        this.publishedRemoteRequest = -1;
        this.acceptedRemoteRequest = -1;
    }

    protected handleRemoteOpponentRequest(request: SimulatorRequest): void {
        if (!this.remoteOpponent) return;
        this.remoteRequestPayload = { ...request, rqid: ++this.remoteRequestSequence };
        this.emitCachedRemoteOpponentRequest();
    }

    protected emitCachedRemoteOpponentRequest(): void {
        const request = this.remoteRequestPayload;
        if (!this.remoteOpponent || !request ||
            this.phase === "finished" || this.isBusy() ||
            this.publishedRemoteRequest === request.rqid) return;
        this.publishedRemoteRequest = request.rqid;
        this.engine.events.emit("battle:remote-request", { ...request });
    }

    private isBusy(): boolean {
        return (
            readFiniteNum(this.introTimer, 0) > 0 ||
            this.hasPendingMoveAnimations
        );
    }

    private isHostTurnLocked(): boolean {
        if (!this.remoteOpponent) return false;
        return readNonEmptyStr(this.pendingRemoteOwnerChoice, "").length > 0;
    }

    private getCombatantNumericHp(combatant: CombatantHpLike): number {
        const currentHp = readFiniteNum(combatant.currentHp, 0);
        return Math.max(0, currentHp);
    }

    private isCombatantFainted(combatant: CombatantHpLike): boolean {
        return this.getCombatantNumericHp(combatant) <= 0;
    }

    protected needsForcedSwitch(): boolean {
        return this.phase !== "finished" && this.hasSimulatorRequest &&
            getRequestKind(this.simulatorRequest) === "switch";
    }

    private syncForcedSwitchPhaseIfNeeded(): boolean {
        const forced = this.needsForcedSwitch();
        if (!forced || this.phase === "finished" || this.hasPendingMoveAnimations) {
            return forced;
        }
        this.phase = "switching";
        const chooserName = readNonEmptyStr(this.choosingPokemon.name, "Pokémon");
        this.statusMessage = battlePrompts.switch(chooserName);
        return true;
    }

    private advanceTurnPhaseBeforeExec(isTeamPreview: boolean): void {
        if (isTeamPreview) return;
        if (this.turnPhases.phase === "final") {
            this.turnPhases.startTurn();
        } else if (this.turnPhases.phase === "initial") {
            this.turnPhases.beginResolution();
        }
    }

    public submitRemoteOpponentChoice(choice: string, rqid: number): boolean {
        const request = this.remoteRequestPayload;
        if (!this.remoteOpponent || !request || this.phase === "finished" ||
            rqid !== request.rqid || rqid !== this.publishedRemoteRequest) return false;
        // A repeated packet after a lost acknowledgement must not play twice.
        if (rqid === this.acceptedRemoteRequest) return true;
        const sanitized = choice.trim();
        const kind = getRequestKind(request);
        if (!sanitized || kind === "wait" ||
            sanitized.startsWith("team ") !== (kind === "teamPreview")) return false;

        this.acceptedRemoteRequest = rqid;
        void this.simulator.chooseOpponent(sanitized).catch(error => {
            if (this.remoteRequestPayload === request) {
                this.handleSimulatorError(toErrorInstance(error), "opponent");
            }
        });
        return true;
    }

    private recoverFromInvalidSwitch(): void {
        this.pendingRemoteOwnerChoice = "";
        this.pendingChoices = this.pendingChoices.map(choice => choice === "pass" ? "pass" : "");
        this.currentRequestSlot = Math.max(0, findFirstEmptyIndex(this.pendingChoices));
        this.updateRequestedMoves(this.currentRequestSlot);
        if (!this.syncForcedSwitchPhaseIfNeeded()) {
            this.phase = "choosing";
            const chooserName = readNonEmptyStr(this.choosingPokemon.name, "Pokémon");
            this.statusMessage = battlePrompts.move(chooserName);
        }
        this.emitCachedRemoteOpponentRequest();
        this.emitBattleState();
    }

    selectMove(index: number): void {
        if (this.isBusy() || this.isHostTurnLocked()) return;

        if (this.isCombatantFainted(this.choosingPokemon)) {
            this.syncForcedSwitchPhaseIfNeeded();
            this.emitBattleState();
            return;
        }

        if (this.syncForcedSwitchPhaseIfNeeded()) {
            this.emitBattleState();
            return;
        }

        if (this.isSlotAlreadyChosen(this.currentRequestSlot)) return;

        if (this.phase === "targeting") {
            const hasTarget = index >= 0 && index < this.targetOptions.length;
            if (!hasTarget || this.targetingMoveSlot < 0) return;
            const target = this.targetOptions[index];
            const moveSlot = this.targetingMoveSlot;
            this.targetOptions = [];
            this.targetingMoveSlot = -1;
            const targetChoice = readNonEmptyStr(target.choice, "");
            this.queueSimulatorChoice(`move ${moveSlot + 1} ${targetChoice}`);
            return;
        }

        const moves = Array.isArray(this.choosingPokemon.moves)
            ? this.choosingPokemon.moves
            : [];
        const hasMove = index >= 0 && index < moves.length;
        if (this.phase !== "choosing" || !hasMove) return;
        const move = moves[index];
        if (Boolean(move.disabled)) return;

        this.selectedMoveIndex = index;
        if (!this.beginTargetSelection(index)) {
            this.queueSimulatorChoice(`move ${index + 1}`);
        }
    }

    requestPlayerSwitch(): void {
        if (
            this.isBusy() ||
            this.isHostTurnLocked() ||
            this.phase !== "choosing" ||
            !this.switchSlots.size
        ) {
            return;
        }
        this.phase = "switching";
        const chooserName = readNonEmptyStr(this.choosingPokemon.name, "Pokémon");
        this.statusMessage = battlePrompts.switch(chooserName);
        this.emitBattleState();
    }

    cancelPlayerSwitch(): void {
        if (this.phase !== "switching" || this.needsForcedSwitch()) return;
        this.phase = "choosing";
        const chooserName = readNonEmptyStr(this.choosingPokemon.name, "Pokémon");
        this.statusMessage = battlePrompts.move(chooserName);
        this.emitBattleState();
    }

    protected get switchSlots(): Map<number, number> {
        return availableSwitches(this.simulatorRequest, this.pendingChoices,
            index => this.resolvePartyIndexFromSimulatorSlot(index));
    }

    switchPlayerPokemon(targetIndex: number): void {
        if (this.phase !== "switching" || this.isBusy() || this.isHostTurnLocked()) return;
        const slot = this.switchSlots.get(targetIndex);
        if (slot === undefined) return;
        this.selectedMoveIndex = 0;
        this.queueSimulatorChoice("switch " + slot);
    }

    protected submitSimulatorChoice(choice: string): void {
        const isTeamPreview = this.hasSimulatorRequest && getRequestKind(this.simulatorRequest) === "teamPreview";

        const hasMoveChoice = choice
            .split(",")
            .some(command =>
                command.trim().startsWith("move ")
            );

        if (
            !isTeamPreview &&
            hasMoveChoice &&
            this.syncForcedSwitchPhaseIfNeeded()
        ) {
            this.emitBattleState();
            return;
        }

        if (this.remoteOpponent && !isTeamPreview) {
            if (this.isHostTurnLocked()) return;
            this.pendingRemoteOwnerChoice = choice;
        }

        this.advanceTurnPhaseBeforeExec(isTeamPreview);
        this.phase = "executing";
        this.statusMessage = isTeamPreview
            ? "A preparar a equipa..."
            : this.remoteOpponent ? battlePrompts.waiting : battlePrompts.executing;
        this.emitBattleState();

        void this.simulator.choose(choice).catch((err) =>
            this.handleSimulatorError(toErrorInstance(err), "player")
        );
    }

    protected handleSimulatorError(error: Error, side?: "player" | "opponent"): void {
        if (this.phase === "finished") return;
        const invalidChoice = isInvalidSwitchError(error) ||
            /\[Invalid choice\]|\[Unavailable choice\]|Can't (?:move|switch)/i.test(error.message);
        if (invalidChoice && side === "opponent" && this.remoteOpponent) {
            if (this.remoteRequestPayload) {
                this.acceptedRemoteRequest = -1;
                this.remoteRequestPayload = {
                    ...this.remoteRequestPayload,
                    rqid: ++this.remoteRequestSequence,
                };
                this.emitCachedRemoteOpponentRequest();
            }
            return;
        }
        if (invalidChoice && (side === "player" || !this.remoteOpponent)) {
            this.recoverFromInvalidSwitch();
        }
        this.statusMessage = `Erro na batalha: ${error.message}`;
        this.emitBattleState();
    }

    protected onAnimationQueueSettled(): void {
        if (this.phase === "finished" || !this.hasDeferredBattleRequest) return;
        if (this.isHostTurnLocked()) return;
        const slot = findFirstEmptyIndex(this.pendingChoices);
        if (slot < 0) return;
        this.currentRequestSlot = slot;
        this.updateRequestedMoves(slot);
        const forced = this.needsForcedSwitch();
        this.phase = forced ? "switching" : "choosing";
        this.setBattleMessage(forced
            ? "Escolhe um Pokémon para continuar."
            : `O que ${this.choosingPokemon.name} vai fazer?`);
    }

    protected handleSimulatorRequest(request: SimulatorRequest): void {
        if (this.phase === "finished") return;
        const kind = getRequestKind(request);
        this.hasDeferredBattleRequest = false;
        this.simulatorRequest = request;
        if (this.remoteOpponent && kind !== "wait") {
            this.pendingRemoteOwnerChoice = "";
        }

        this.hasSimulatorRequest = true;

        this.targetOptions = [];
        this.targetingMoveSlot = -1;

        this.scheduleRequestPokemonSync(request);
        this.syncPartyTypesForGeneration();

        if (kind === "wait") {
            this.pendingChoices = [];
            this.phase = "executing";
            if (!this.hasPendingMoveAnimations) this.setBattleMessage("A aguardar o simulador...");
            this.emitBattleState();
            return;
        }

        if (kind === "teamPreview") {
            let order = "";
            for (let i = 0; i < this.playerParty.length; i += 1) {
                order += String(i + 1);
            }
            this.submitSimulatorChoice(`team ${order}`);
            return;
        }

        // Active indexes are updated by confirmed switch protocol events.

        this.prepareSlotsAndTurnPhase(request);
        const firstEmpty = findFirstEmptyIndex(this.pendingChoices);
        this.currentRequestSlot = Math.max(0, firstEmpty);
        this.updateRequestedMoves(this.currentRequestSlot);
        const forced = kind === "switch";
        if (hasCompleteChoices(this.pendingChoices)) {
            this.submitSimulatorChoice(this.getPendingSimulatorChoice());
            return;
        }

        if (!forced && this.turnPhases.phase === "final") {
            this.turnPhases.startTurn();
        }

        if (this.hasPendingMoveAnimations) {
            this.hasDeferredBattleRequest = true;
            return;
        }

        const trimmedEnemy = readNonEmptyStr(this.enemyLabel, "");
        const enemyName = trimmedEnemy.length > 0 ? trimmedEnemy : "oponente";
        const chooserName = readNonEmptyStr(this.choosingPokemon.name, "Pokémon");
        const nextPhase: "choosing" | "switching" = forced ? "switching" : "choosing";
        const nextMsg = forced
            ? battlePrompts.switch(chooserName)
            : readNonEmptyStr(this.pendingRemoteOwnerChoice, "").length > 0
                ? `A aguardar ${enemyName}...`
                : battlePrompts.move(chooserName);

        this.selectedMoveIndex = 0;
        this.phase = nextPhase;
        this.setBattleMessage(nextMsg);
        this.emitCachedRemoteOpponentRequest();
        this.emitBattleState();

    }

    protected updateRequestedMoves(slot: number): void {
        const requestedMoves = this.hasSimulatorRequest ? this.simulatorRequest.active?.[slot]?.moves : undefined;
        const rawSecondIndex = readFiniteNum(this.activePlayerSecondIndex, -1);
        const activeIndex =
            slot === 1 && rawSecondIndex >= 0 ? rawSecondIndex : this.activePlayerIndex;
        if (activeIndex < 0 || activeIndex >= this.playerParty.length) return;
        const combatant = this.playerParty[activeIndex];
        if (!Array.isArray(requestedMoves) || requestedMoves.length === 0) return;

        const existingMoves = Array.isArray(combatant.moves) ? combatant.moves : [];
        const updatedMoves: BattleMove[] = [];

        for (let i = 0; i < requestedMoves.length; i += 1) {
            const move = requestedMoves[i];
            try {
                updatedMoves.push(
                    getBattleMoveForGeneration(this.ruleset.generation, move)
                );
            } catch {
                let matchedExisting = false;
                const reqId = readNonEmptyStr(move.id, "");
                const reqNameLower = readNonEmptyStr(move.move, "").toLowerCase();

                for (let j = 0; j < existingMoves.length; j += 1) {
                    const candidate = existingMoves[j];
                    const candId = readNonEmptyStr(candidate.id, "");
                    const candNameLower = readNonEmptyStr(candidate.name, "").toLowerCase();
                    if (
                        (reqId.length > 0 && candId === reqId) ||
                        (reqNameLower.length > 0 && candNameLower === reqNameLower)
                    ) {
                        updatedMoves.push(candidate);
                        matchedExisting = true;
                        break;
                    }
                }

                if (!matchedExisting) {
                    const fallbackId =
                        reqId.length > 0
                            ? reqId
                            : reqNameLower.replace(/[^a-z0-9]/g, "");
                    const rawTarget = readNonEmptyStr(move.target, "");
                    const rawPp = readFiniteNum(move.pp, 0);
                    const rawMaxPp = readFiniteNum(move.maxpp, 0);
                    updatedMoves.push({
                        id: fallbackId,
                        name: readNonEmptyStr(move.move, fallbackId),
                        type: "normal",
                        category: "physical",
                        power: 40,
                        accuracy: 100,
                        priority: 0,
                        target: rawTarget.length > 0 ? rawTarget : "normal",
                        pp: rawPp > 0 ? rawPp : 10,
                        maxPp: rawMaxPp > 0 ? rawMaxPp : 10,
                        selfBoost: { stat: "attack", stages: 0 },
                        selfBoosts: [],
                        targetDebuff: { stat: "attack", stages: 0, chance: 0 },
                        targetDebuffs: [],
                        statusEffect: {
                            status: "poison",
                            chance: 0,
                            target: "enemy",
                        },
                        healRatio: 0,
                        drainRatio: 0,
                        recoilRatio: 0,
                        minHits: 1,
                        maxHits: 1,
                        criticalStage: 0,
                        disabled: Boolean(move.disabled),
                        description: "",
                    });
                }
            }
        }

        combatant.moves = updatedMoves;
    }

    protected queueSimulatorChoice(choice: string): void {
        this.targetOptions = [];
        this.targetingMoveSlot = -1;

        if (choice.indexOf("move ") === 0) {
            if (this.syncForcedSwitchPhaseIfNeeded()) {
                this.emitBattleState();
                return;
            }

            if (this.isCombatantFainted(this.choosingPokemon)) {
                return;
            }
        }

        if (this.pendingChoices.length <= 1) {
            this.submitSimulatorChoice(choice);
            return;
        }

        if (this.isSlotAlreadyChosen(this.currentRequestSlot)) return;

        this.pendingChoices[this.currentRequestSlot] = choice;
        const nextSlot = findFirstEmptyIndex(this.pendingChoices);

        if (nextSlot < 0) {
            const pendingChoice = this.getPendingSimulatorChoice();
            this.submitSimulatorChoice(pendingChoice.length > 0 ? pendingChoice : "pass");
            return;
        }

        this.currentRequestSlot = nextSlot;
        this.updateRequestedMoves(nextSlot);
        this.selectedMoveIndex = 0;
        const forced = this.needsForcedSwitch();
        this.phase = forced ? "switching" : "choosing";
        const chooserName = readNonEmptyStr(this.choosingPokemon.name, "Pokémon");
        this.statusMessage = forced
            ? battlePrompts.switch(chooserName)
            : battlePrompts.move(chooserName);
        this.emitBattleState();
    }

    protected getPendingSimulatorChoice(): string {
        return formatChoicesPayload(this.pendingChoices);
    }

    private isSlotAlreadyChosen(slot: number): boolean {
        if (slot < 0 || slot >= this.pendingChoices.length) return false;
        return readNonEmptyStr(this.pendingChoices[slot], "").length > 0;
    }
}
