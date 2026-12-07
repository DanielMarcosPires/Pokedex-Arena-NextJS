import { BattleSceneRequestSync } from "./BattleSceneRequestSync";
import {
    getBattleMoveForGeneration,
    type SimulatorRequest,
} from "../../../battle/pokemonShowdownSimulator";
import { BATTLE_1V1_MUSIC } from "../../battle-scene/types";
import type { BattleMove } from "../../../battle/BattleRules";
import type { BattleRequestPayload } from "@/components/game/game-canvas/useBattleEngineLifecycle";

type WinnerSide = "player" | "enemy" | "none";

interface CombatantHpLike {
    currentHp: number;
    hp: number;
    name: string;
}

interface ActiveMoveSlotLike {
    moves: Parameters<typeof getBattleMoveForGeneration>[1][];
}

interface SimulatorRequestShape {
    active: ActiveMoveSlotLike[];
    forceSwitch: boolean[];
    side: {
        pokemon: Array<{
            ident: string;
            details: string;
            condition: string;
            active: boolean;
        }>;
    };
    teamPreview: boolean;
}

const DEFAULT_REQUEST_SHAPE: SimulatorRequestShape = {
    active: [],
    forceSwitch: [],
    side: { pokemon: [] },
    teamPreview: false,
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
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

function toRequestShape(request: SimulatorRequest): SimulatorRequestShape {
    if (!isRecord(request)) return DEFAULT_REQUEST_SHAPE;

    const active = Array.isArray(request.active)
        ? (request.active as ActiveMoveSlotLike[])
        : [];
    const forceSwitch = Array.isArray(request.forceSwitch)
        ? request.forceSwitch.map(Boolean)
        : [];

    const side = isRecord(request.side) ? request.side : {};
    const pokemon = Array.isArray(side.pokemon)
        ? (side.pokemon as SimulatorRequestShape["side"]["pokemon"])
        : [];

    return {
        active,
        forceSwitch,
        side: { pokemon },
        teamPreview: Boolean(request.teamPreview),
    };
}

function buildRemoteRequestPayload(
    request: SimulatorRequestShape
): BattleRequestPayload {
    return {
        teamPreview: request.teamPreview,
        activeCount: request.active.length,
        forceSwitchCount: request.forceSwitch.length,
        pokemonCount: request.side.pokemon.length,
    };
}

function toErrorInstance(err: unknown): Error {
    if (err instanceof Error) return err;
    const text = readNonEmptyStr(err, "");
    return new Error(text.length > 0 ? text : "Erro desconhecido no simulador.");
}

function containsNumber(list: readonly number[], target: number): boolean {
    return list.includes(target);
}

function findFirstEmptyIndex(list: readonly string[]): number {
    return list.findIndex((choice) => readNonEmptyStr(choice, "").length === 0);
}

function allChoicesPopulated(list: readonly string[]): boolean {
    return list.length > 0 && list.every((choice) => readNonEmptyStr(choice, "").length > 0);
}

function anyBooleanTrue(list: readonly boolean[]): boolean {
    return list.some(Boolean);
}

function isInvalidSwitchError(error: Error): boolean {
    return error.message.includes("Can't switch: You can't switch to an active Pokémon");
}

export class BattleSceneRequests extends BattleSceneRequestSync {
    protected pendingRemoteOwnerChoice = "";
    protected pendingRemoteOpponentChoice = "";
    private lastRemoteOpponentRequest: SimulatorRequestShape = {
        active: [],
        forceSwitch: [],
        side: { pokemon: [] },
        teamPreview: false,
    };
    private hasLastRemoteOpponentRequest = false;
    private flushingRemoteChoices = false;
    private manualSwitchActive = false;

    protected startBattleMusic(): void {
        if (typeof this.music.stop === "function") {
            this.music.stop();
        }
        this.music.playLoop(BATTLE_1V1_MUSIC.src, {
            volume: BATTLE_1V1_MUSIC.volume,
            startAt: BATTLE_1V1_MUSIC.startAt,
            loopStart: BATTLE_1V1_MUSIC.loopStart,
            loopEnd: BATTLE_1V1_MUSIC.loopEnd,
        });
    }

    protected resetSequentialOnlineTurn(): void {
        this.pendingRemoteOwnerChoice = "";
        this.pendingRemoteOpponentChoice = "";
        this.lastRemoteOpponentRequest = {
            active: [],
            forceSwitch: [],
            side: { pokemon: [] },
            teamPreview: false,
        };
        this.hasLastRemoteOpponentRequest = false;
        this.flushingRemoteChoices = false;
        this.manualSwitchActive = false;
    }

    protected handleRemoteOpponentRequest(request: SimulatorRequest): void {
        if (!this.remoteOpponent) return;
        const normalized = toRequestShape(request);
        this.lastRemoteOpponentRequest = normalized;
        this.hasLastRemoteOpponentRequest = true;
        this.engine.events.emit(
            "battle:remote-request",
            buildRemoteRequestPayload(normalized)
        );
    }

    private emitCachedRemoteOpponentRequest(): void {
        if (!this.remoteOpponent || !this.hasLastRemoteOpponentRequest) return;
        this.engine.events.emit(
            "battle:remote-request",
            buildRemoteRequestPayload(this.lastRemoteOpponentRequest)
        );
    }

    private isBusy(): boolean {
        return (
            readFiniteNum(this.introTimer, 0) > 0 ||
            this.hasPendingMoveAnimations ||
            this.flushingRemoteChoices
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

    private hasAliveCombatants(party: readonly CombatantHpLike[]): boolean {
        if (!Array.isArray(party)) return false;
        for (let i = 0; i < party.length; i += 1) {
            if (this.getCombatantNumericHp(party[i]) > 0) {
                return true;
            }
        }
        return false;
    }

    private countAvailableBenchPokemon(): number {
        const actives = this.activePlayerIndexes;
        const pendingSwitches = this.pendingPlayerSwitches;
        let available = 0;

        for (let i = 0; i < this.playerParty.length; i += 1) {
            if (this.isCombatantFainted(this.playerParty[i])) {
                continue;
            }
            if (containsNumber(actives, i)) {
                continue;
            }
            let alreadyQueued = false;
            for (let j = 0; j < pendingSwitches.length; j += 1) {
                if (readFiniteNum(pendingSwitches[j].partyIndex, -1) === i) {
                    alreadyQueued = true;
                    break;
                }
            }
            if (!alreadyQueued) {
                available += 1;
            }
        }
        return available;
    }

    protected resolveBattleWinnerSide(explicitWinnerSide: WinnerSide): WinnerSide {
        const playerAlive = this.hasAliveCombatants(this.playerParty);
        const enemyAlive = this.hasAliveCombatants(this.enemyParty);

        if (!playerAlive && enemyAlive) return "enemy";
        if (!enemyAlive && playerAlive) return "player";
        if (!playerAlive && !enemyAlive) return "none";
        return explicitWinnerSide;
    }

    private clearTransientBattleState(): void {
        this.moveAnimationQueue = [];
    }

    protected finalizeBattleWithWinner(_explicitWinnerSide: WinnerSide = "none"): void {
        this.resetSequentialOnlineTurn();
        this.phase = "finished";
        this.clearTransientBattleState();
        this.emitBattleState();
    }

    private hasForceSwitchFlag(request: SimulatorRequestShape): boolean {
        return anyBooleanTrue(request.forceSwitch);
    }

    private isSlotForcedToSwitch(
        request: SimulatorRequestShape,
        slot: number
    ): boolean {
        if (slot >= 0 && slot < request.forceSwitch.length) {
            if (Boolean(request.forceSwitch[slot])) {
                return true;
            }
        }
        if (slot >= 0 && slot < this.forceSwitchSlots.length) {
            if (Boolean(this.forceSwitchSlots[slot])) {
                return true;
            }
        }
        const actives = this.activePlayerIndexes;
        if (slot >= 0 && slot < actives.length) {
            const partyIdx = actives[slot];
            if (partyIdx >= 0 && partyIdx < this.playerParty.length) {
                return this.isCombatantFainted(this.playerParty[partyIdx]);
            }
        }
        return false;
    }

    private needsForcedSwitch(request: SimulatorRequestShape): boolean {
        if (this.phase === "finished") return false;
        if (this.countAvailableBenchPokemon() <= 0) return false;
        if (this.hasForceSwitchFlag(request)) return true;
        if (anyBooleanTrue(this.forceSwitchSlots)) return true;
        if (this.isCombatantFainted(this.player)) return true;
        if (this.isCombatantFainted(this.choosingPokemon)) return true;

        const activeList = this.activePlayerIndexes;
        for (let i = 0; i < activeList.length; i += 1) {
            const idx = activeList[i];
            if (idx >= 0 && idx < this.playerParty.length) {
                if (this.isCombatantFainted(this.playerParty[idx])) {
                    return true;
                }
            }
        }
        return false;
    }

    private syncForcedSwitchPhaseIfNeeded(request: SimulatorRequestShape): boolean {
        const forced = this.needsForcedSwitch(request);
        if (!forced || this.phase === "finished" || this.hasPendingMoveAnimations) {
            return forced;
        }
        this.manualSwitchActive = false;
        this.phase = "switching";
        const chooserName = readNonEmptyStr(this.choosingPokemon.name, "Pokémon");
        this.statusMessage = `Escolhe quem entra no lugar de ${chooserName}.`;
        return true;
    }

    protected override emitBattleState(): void {
        super.emitBattleState();
    }

    protected canOpenSwitchModal(forced: boolean): boolean {
        if (this.phase === "finished" || this.hasPendingMoveAnimations) return false;
        return forced || this.phase === "choosing";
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

        const sanitized = readNonEmptyStr(choice, "");
        if (sanitized.length === 0) {
            this.handleSimulatorError(new Error("Escolha remota inválida ou vazia."));
            return;
        }

        const currentRequest = this.hasSimulatorRequest
            ? toRequestShape(this.simulatorRequest)
            : DEFAULT_REQUEST_SHAPE;

        if (sanitized.indexOf("team ") === 0) {
            if (!currentRequest.teamPreview) return;
            this.executeImmediateOpponentChoice(sanitized, "A preparar a equipa...");
            return;
        }

        const isImmediateSwitch =
            sanitized.indexOf("switch ") === 0 &&
            (this.hasForceSwitchFlag(currentRequest) ||
                this.turnPhases.phase === "final" ||
                this.turnPhases.phase === "resolution");

        if (isImmediateSwitch) {
            this.advanceTurnPhaseBeforeExec(false);
            this.executeImmediateOpponentChoice(sanitized, "A batalha está a decorrer...");
            return;
        }

        this.pendingRemoteOpponentChoice = sanitized;

        if (this.hasPendingMoveAnimations || this.flushingRemoteChoices) {
            return;
        }

        if (
            readNonEmptyStr(this.pendingRemoteOwnerChoice, "").length === 0 &&
            !this.needsForcedSwitch(currentRequest)
        ) {
            this.phase = "choosing";
            const chooserName = readNonEmptyStr(this.choosingPokemon.name, "Pokémon");
            this.statusMessage = `O que ${chooserName} vai fazer?`;
            this.emitBattleState();
        }

        void this.tryFlushRemoteTurnChoices();
    }

    private executeImmediateOpponentChoice(choice: string, status: string): void {
        this.phase = "executing";
        this.statusMessage = status;
        this.emitBattleState();
        void this.simulator.chooseOpponent(choice).catch((err) =>
            this.handleSimulatorError(toErrorInstance(err))
        );
    }

    private async tryFlushRemoteTurnChoices(): Promise<void> {
        if (this.flushingRemoteChoices || this.hasPendingMoveAnimations) return;

        const currentRequest = this.hasSimulatorRequest
            ? toRequestShape(this.simulatorRequest)
            : DEFAULT_REQUEST_SHAPE;
        const hostWaiting = findFirstEmptyIndex(this.pendingChoices) >= 0;
        const ownerChoice = readNonEmptyStr(this.pendingRemoteOwnerChoice, "");
        const opponentChoice = readNonEmptyStr(this.pendingRemoteOpponentChoice, "");
        const hasForceSwitch = this.hasForceSwitchFlag(currentRequest);
        const hasAnyRemoteChoice =
            ownerChoice.length > 0 || opponentChoice.length > 0;

        const readyToFlush =
            (ownerChoice.length > 0 && opponentChoice.length > 0) ||
            (!hostWaiting && hasAnyRemoteChoice) ||
            (hasForceSwitch && hasAnyRemoteChoice);

        if (!readyToFlush) return;

        this.flushingRemoteChoices = true;
        this.pendingRemoteOwnerChoice = "";
        this.pendingRemoteOpponentChoice = "";

        this.advanceTurnPhaseBeforeExec(false);
        this.phase = "executing";
        this.statusMessage = "A batalha está a decorrer...";
        this.emitBattleState();

        try {
            if (ownerChoice.length > 0) await this.simulator.choose(ownerChoice);
            if (opponentChoice.length > 0) {
                await this.simulator.chooseOpponent(opponentChoice);
            }
        } catch (error) {
            const err = toErrorInstance(error);
            if (isInvalidSwitchError(err)) {
                this.recoverFromInvalidSwitch();
                return;
            }
            this.handleSimulatorError(err);
        } finally {
            this.flushingRemoteChoices = false;
            if (
                !this.hasPendingMoveAnimations &&
                (readNonEmptyStr(this.pendingRemoteOwnerChoice, "").length > 0 ||
                    readNonEmptyStr(this.pendingRemoteOpponentChoice, "").length > 0)
            ) {
                void this.tryFlushRemoteTurnChoices();
            }
        }
    }

    private recoverFromInvalidSwitch(): void {
        this.resetSequentialOnlineTurn();
        const currentRequest = this.hasSimulatorRequest
            ? toRequestShape(this.simulatorRequest)
            : DEFAULT_REQUEST_SHAPE;
        if (!this.syncForcedSwitchPhaseIfNeeded(currentRequest)) {
            this.phase = "choosing";
            const chooserName = readNonEmptyStr(this.choosingPokemon.name, "Pokémon");
            this.statusMessage = `O que ${chooserName} vai fazer?`;
        }
        this.emitCachedRemoteOpponentRequest();
        this.emitBattleState();
    }

    selectMove(index: number): void {
        if (this.isBusy() || this.isHostTurnLocked()) return;

        const currentRequest = this.hasSimulatorRequest
            ? toRequestShape(this.simulatorRequest)
            : DEFAULT_REQUEST_SHAPE;

        if (this.isCombatantFainted(this.choosingPokemon)) {
            this.syncForcedSwitchPhaseIfNeeded(currentRequest);
            this.emitBattleState();
            return;
        }

        if (this.syncForcedSwitchPhaseIfNeeded(currentRequest)) {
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
            !this.canOpenSwitchModal(false)
        ) {
            return;
        }
        this.manualSwitchActive = true;
        this.phase = "switching";
        const chooserName = readNonEmptyStr(this.choosingPokemon.name, "Pokémon");
        this.statusMessage = `Escolhe quem entra no lugar de ${chooserName}.`;
        this.emitBattleState();
        this.engine.events.emit("battle:manual-switch-request", { active: true });
    }

    cancelPlayerSwitch(): void {
        const currentRequest = this.hasSimulatorRequest
            ? toRequestShape(this.simulatorRequest)
            : DEFAULT_REQUEST_SHAPE;
        if (!this.manualSwitchActive || this.needsForcedSwitch(currentRequest)) return;
        this.manualSwitchActive = false;
        this.phase = "choosing";
        const chooserName = readNonEmptyStr(this.choosingPokemon.name, "Pokémon");
        this.statusMessage = `O que ${chooserName} vai fazer?`;
        this.emitBattleState();
    }

    private isSimSlotQueuedInPendingChoices(simSlotNumber: number): boolean {
        const targetCmd = `switch ${simSlotNumber}`;
        for (let i = 0; i < this.pendingChoices.length; i += 1) {
            const entry = readNonEmptyStr(this.pendingChoices[i], "");
            if (entry === targetCmd) {
                return true;
            }
        }
        return false;
    }

    private isSameCombatantInFieldOrPending(targetIndex: number): boolean {
        if (targetIndex < 0 || targetIndex >= this.playerParty.length) {
            return true;
        }
        const target = this.playerParty[targetIndex];
        const targetUid = readNonEmptyStr(target.uid, "");

        const activeList = this.activePlayerIndexes;
        for (let i = 0; i < activeList.length; i += 1) {
            const actIdx = activeList[i];
            if (actIdx === targetIndex) {
                return true;
            }
            if (actIdx >= 0 && actIdx < this.playerParty.length) {
                const actCombatant = this.playerParty[actIdx];
                if (actCombatant === target) {
                    return true;
                }
                const actUid = readNonEmptyStr(actCombatant.uid, "");
                if (targetUid.length > 0 && actUid === targetUid) {
                    return true;
                }
            }
        }

        const pendingSwitches = this.pendingPlayerSwitches;
        for (let i = 0; i < pendingSwitches.length; i += 1) {
            const pIdx = readFiniteNum(pendingSwitches[i].partyIndex, -1);
            if (pIdx === targetIndex) {
                return true;
            }
            if (pIdx >= 0 && pIdx < this.playerParty.length) {
                const pCombatant = this.playerParty[pIdx];
                if (pCombatant === target) {
                    return true;
                }
                const pUid = readNonEmptyStr(pCombatant.uid, "");
                if (targetUid.length > 0 && pUid === targetUid) {
                    return true;
                }
            }
        }

        return false;
    }

    private isSideEntryActive(entry: unknown): boolean {
        return isRecord(entry) && Boolean(entry.active);
    }

    switchPlayerPokemon(targetIndex: number): void {
        console.log("[SWITCH START]", {
            targetIndex,
            phase: this.phase,
            busy: this.isBusy(),
            hostLocked: this.isHostTurnLocked(),
            canSwitch: this.canSwitchToPartyIndex(targetIndex),
        });

        if (
            this.phase !== "switching" ||
            this.isBusy() ||
            this.isHostTurnLocked() ||
            !this.canSwitchToPartyIndex(targetIndex)
        ) {
            console.warn("[SWITCH] Validação inicial bloqueada");
            return;
        }

        const simSlot =
            this.resolveHostSimulatorSlotForPartyIndex(targetIndex);

        console.log("[SWITCH MAPPING]", {
            targetIndex,
            simSlot,
            targetPokemon: this.playerParty[targetIndex],
            hasSimulatorRequest: this.hasSimulatorRequest,
            simulatorRequest: this.simulatorRequest,
        });

        if (simSlot < 0) {
            console.warn("[SWITCH] Pokémon não localizado no simulador");

            this.statusMessage =
                "Este Pokémon não está disponível para troca.";

            this.emitBattleState();
            return;
        }

        console.log("[SWITCH PENDING]", {
            pendingChoices: [...this.pendingChoices],
            currentRequestSlot: this.currentRequestSlot,
        });

        if (this.pendingChoices.length > 0) {
            const nextSlot = findFirstEmptyIndex(this.pendingChoices);

            console.log("[SWITCH NEXT SLOT]", nextSlot);

            if (nextSlot < 0) {
                console.warn("[SWITCH] Nenhum slot de escolha disponível");
                return;
            }

            this.currentRequestSlot = nextSlot;
        }

        this.manualSwitchActive = false;
        this.selectedMoveIndex = 0;

        const choice = `switch ${simSlot + 1}`;

        console.log("[SWITCH COMMAND]", choice);

        this.queueSimulatorChoice(choice);
    }

    private isConditionFainted(conditionText: string): boolean {
        const clean = readNonEmptyStr(conditionText, "").toLowerCase();
        if (clean.length === 0) return false;
        if (clean === "0" || clean.indexOf("0 ") === 0 || clean.indexOf("0/") === 0) {
            return true;
        }
        return clean.indexOf("fnt") >= 0;
    }

    private resolveHostSimulatorSlotForPartyIndex(partyIndex: number): number {
        if (!this.hasSimulatorRequest) return -1;
        const entries = toRequestShape(this.simulatorRequest).side.pokemon;
        const matches = entries.map((_, index) => index).filter(index =>
            this.resolvePartyIndexFromSimulatorSlot(index) === partyIndex
        );
        if (matches.length !== 1) return -1;
        const index = matches[0];
        const entry = entries[index];
        if (this.isSideEntryActive(entry) || this.isConditionFainted(entry.condition) ||
            this.isSimSlotQueuedInPendingChoices(index + 1)) return -1;
        return index;
    }

    protected submitSimulatorChoice(choice: string): void {
        const currentRequest = this.hasSimulatorRequest
            ? toRequestShape(this.simulatorRequest)
            : DEFAULT_REQUEST_SHAPE;
        const isTeamPreview = currentRequest.teamPreview;
        this.manualSwitchActive = false;

        const hasMoveChoice = choice
            .split(",")
            .some(command =>
                command.trim().startsWith("move ")
            );

        if (
            !isTeamPreview &&
            hasMoveChoice &&
            this.syncForcedSwitchPhaseIfNeeded(currentRequest)
        ) {
            this.emitBattleState();
            return;
        }

        if (this.remoteOpponent && !isTeamPreview) {
            this.pendingRemoteOwnerChoice = choice;
            const hasForceSwitch = this.hasForceSwitchFlag(currentRequest);
            if (readNonEmptyStr(this.pendingRemoteOpponentChoice, "").length === 0) {
                this.phase = hasForceSwitch ? "switching" : "executing";
                this.statusMessage = `A aguardar ${this.enemyLabel} escolher...`;
            } else {
                this.phase = "executing";
                this.statusMessage = "A batalha está a decorrer...";
            }
            this.emitBattleState();
            if (!hasForceSwitch) {
                this.emitCachedRemoteOpponentRequest();
            }
            void this.tryFlushRemoteTurnChoices();
            return;
        }

        this.advanceTurnPhaseBeforeExec(isTeamPreview);
        this.phase = "executing";
        this.statusMessage = isTeamPreview
            ? "A preparar a equipa..."
            : "A batalha está a decorrer...";
        this.emitBattleState();

        void this.simulator.choose(choice).catch((err) =>
            this.handleSimulatorError(toErrorInstance(err))
        );
    }

    protected handleSimulatorError(error: Error): void {
        if (isInvalidSwitchError(error) && this.phase !== "finished") {
            this.pendingChoices = this.pendingChoices.map(choice => choice === "pass" ? "pass" : "");
            this.currentRequestSlot = Math.max(0, findFirstEmptyIndex(this.pendingChoices));
            this.recoverFromInvalidSwitch();
            return;
        }
        this.resetSequentialOnlineTurn();
        this.phase = "finished";
        this.clearTransientBattleState();
        this.statusMessage = `Erro na batalha: ${error.message}`;
        this.emitBattleState();
    }

    protected handleSimulatorRequest(request: SimulatorRequest): void {
        this.simulatorRequest = request;

        this.hasSimulatorRequest = true;

        console.log("[BATTLE REQUEST]", {
            generation: this.ruleset.generation,
            phase: this.phase,
            active: request.active,
            forceSwitch: request.forceSwitch,
            request,
        });

        const requestShape = toRequestShape(request);

        this.targetOptions = [];
        this.targetingMoveSlot = -1;
        this.manualSwitchActive = false;

        const requestedByPartyIndex = this.mapRequestedPokemonByPartyIndex(
            requestShape.side.pokemon
        );
        this.scheduleRequestPokemonSync(request);
        this.syncPartyTypesForGeneration();

        if (requestShape.teamPreview) {
            let order = "";
            for (let i = 0; i < this.playerParty.length; i += 1) {
                order += String(i + 1);
            }
            this.submitSimulatorChoice(`team ${order}`);
            return;
        }

        // Active indexes are updated by confirmed switch protocol events.

        const activeSlotCount = requestShape.active.length;
        const forceSwitchFlags = requestShape.forceSwitch;
        if (activeSlotCount === 0 && !anyBooleanTrue(forceSwitchFlags)) return;

        if (activeSlotCount > 0) {
            this.prepareSlotsAndTurnPhase(
                request,
                requestedByPartyIndex
            );
        } else {
            const slotCount = Math.max(1, forceSwitchFlags.length);

            const nextChoices: string[] = [];
            const nextForceSwitch: boolean[] = [];

            for (let i = 0; i < slotCount; i += 1) {
                const isForced = Boolean(forceSwitchFlags[i]);

                nextChoices.push(isForced ? "" : "pass");
                nextForceSwitch.push(isForced);
            }

            this.pendingChoices = nextChoices;
            this.forceSwitchSlots = nextForceSwitch;
            this.switchOnlyRequest = true;
        }

        const firstEmptyAfterInit = findFirstEmptyIndex(this.pendingChoices);
        this.currentRequestSlot = firstEmptyAfterInit >= 0 ? firstEmptyAfterInit : 0;
        this.updateRequestedMoves(this.currentRequestSlot);

        const forced = this.needsForcedSwitch(requestShape);
        if (forced) {
            const slotCount = Math.max(
                1,
                forceSwitchFlags.length,
                this.pendingChoices.length,
                this.activePlayerIndexes.length
            );
            let remainingBench = this.countAvailableBenchPokemon();
            const forcedChoices: string[] = [];
            for (let i = 0; i < slotCount; i += 1) {
                const slotNeedsSwitch = this.isSlotForcedToSwitch(requestShape, i);
                if (slotNeedsSwitch && remainingBench > 0) {
                    forcedChoices.push("");
                    remainingBench -= 1;
                } else {
                    forcedChoices.push("pass");
                }
            }
            this.pendingChoices = forcedChoices;
            const firstEmptyForced = findFirstEmptyIndex(this.pendingChoices);
            this.currentRequestSlot =
                firstEmptyForced >= 0 ? firstEmptyForced : 0;
        } else if (allChoicesPopulated(this.pendingChoices)) {
            const pendingChoice = this.getPendingSimulatorChoice();
            this.submitSimulatorChoice(pendingChoice.length > 0 ? pendingChoice : "pass");
            return;
        }

        if (!forced && this.turnPhases.phase === "final") {
            this.turnPhases.startTurn();
        }

        if (this.hasPendingMoveAnimations) {
            return;
        }

        const trimmedEnemy = readNonEmptyStr(this.enemyLabel, "");
        const enemyName = trimmedEnemy.length > 0 ? trimmedEnemy : "oponente";
        const chooserName = readNonEmptyStr(this.choosingPokemon.name, "Pokémon");
        const nextPhase: "choosing" | "switching" = forced ? "switching" : "choosing";
        const nextMsg = forced
            ? `Escolhe quem entra no lugar de ${chooserName}.`
            : readNonEmptyStr(this.pendingRemoteOwnerChoice, "").length > 0
                ? `A aguardar ${enemyName}...`
                : `O que ${chooserName} vai fazer?`;

        this.selectedMoveIndex = 0;
        this.phase = nextPhase;
        this.setBattleMessage(nextMsg);
        this.emitCachedRemoteOpponentRequest();
        this.emitBattleState();

        if (readNonEmptyStr(this.pendingRemoteOpponentChoice, "").length > 0) {
            void this.tryFlushRemoteTurnChoices();
        }
    }

    protected updateRequestedMoves(slot: number): void {
        const requestShape = this.hasSimulatorRequest
            ? toRequestShape(this.simulatorRequest)
            : DEFAULT_REQUEST_SHAPE;
        const hasSlot = slot >= 0 && slot < requestShape.active.length;
        const requestedMoves = hasSlot ? requestShape.active[slot].moves : [];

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

        const currentRequest = this.hasSimulatorRequest
            ? toRequestShape(this.simulatorRequest)
            : DEFAULT_REQUEST_SHAPE;
        if (choice.indexOf("move ") === 0) {
            if (this.syncForcedSwitchPhaseIfNeeded(currentRequest)) {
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
        const forced = this.needsForcedSwitch(currentRequest);
        this.phase = forced ? "switching" : "choosing";
        const slotLabel = nextSlot === 0 ? "1.º Pokémon" : "2.º Pokémon";
        const chooserName = readNonEmptyStr(this.choosingPokemon.name, "Pokémon");
        this.statusMessage = forced
            ? `Escolhe quem entra no ${slotLabel} (${chooserName}).`
            : `O que ${chooserName} vai fazer?`;
        this.emitBattleState();
    }

    protected getPendingSimulatorChoice(): string {
        const parts: string[] = [];
        for (let i = 0; i < this.pendingChoices.length; i += 1) {
            const clean = readNonEmptyStr(this.pendingChoices[i], "");
            if (clean.length > 0) {
                parts.push(clean);
            }
        }
        return parts.join(", ");
    }

    private isSlotAlreadyChosen(slot: number): boolean {
        if (slot < 0 || slot >= this.pendingChoices.length) return false;
        return readNonEmptyStr(this.pendingChoices[slot], "").length > 0;
    }

    private canSwitchToPartyIndex(targetIndex: number): boolean {
        if (!Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= this.playerParty.length) return false;
        if (this.isSameCombatantInFieldOrPending(targetIndex)) return false;
        return !this.isCombatantFainted(this.playerParty[targetIndex]);
    }
}