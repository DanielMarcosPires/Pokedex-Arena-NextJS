import { battlePrompts } from "@/game/battle/turn/battlePrompts";
import type { BattleCombatant, PartySlotSummary } from "@/game/battle/BattleStats";
import type { BattleSwitchOption } from "@/game/battle/BattleRenderer";
import type { BattleMove } from "@/game/battle/BattleRules";
import {
    getBattleMoveForGeneration,
    type SimulatorRequest,
} from "@/game/battle/pokemonShowdownSimulator";
import type { HudState } from "@/components/game/battle-hud/types";
import { buildSwitchOptions } from "@/game/battle/rendering/battleFrame";
import { mapParty } from "../adapters/onlineBattlePartyMapper";
import { resolveOnlineTurnStage } from "./onlineTurnState";
import { EMPTY_COMBATANT } from "../BattleStageView";

export interface ConcreteChoiceTarget {
    name: string;
    choice: number;
    label: string;
}

export interface ConcretePendingTarget {
    moveIndex: number;
    targets: ConcreteChoiceTarget[];
}

export interface ConcreteActiveMove {
    move: string;
    id: string;
    pp: number;
    maxpp: number;
    target: string;
    disabled: boolean;
}

export interface ConcretePartyRequestItem {
    active: boolean;
    condition: string;
}

export interface OnlineBattleChoicesSlice {
    activePartyIndexByRequest: Map<number, number>;
    activePartyIndexes: Set<number>;
    partyRequests: ConcretePartyRequestItem[];
    isForceSwitch: boolean;
    isFinished: boolean;
    canChoose: boolean;
    switchMenuVisible: boolean;
    canCancelSwitch: boolean;
    switchSlots: ReadonlyMap<number, number>;
    currentPokemonName: string;
    choiceError: string;
    activeMoves: ConcreteActiveMove[];
    pendingTarget: ConcretePendingTarget;
}

export interface OnlineBattleViewModel {
    selfParty: BattleCombatant[];
    foeParty: BattleCombatant[];
    selfSum: PartySlotSummary[];
    foeSum: PartySlotSummary[];
    selfIdx: number;
    foeIdx: number;
    activeSelf: BattleCombatant;
    activeFoe: BattleCombatant;
    canCancel: boolean;
    switchOptions: BattleSwitchOption[];
    phase: ReturnType<typeof resolveOnlineTurnStage>["stage"];
    locked: boolean;
    message: string;
}

export const EMPTY_SIMULATOR_REQUEST: SimulatorRequest = {
    phase: "",
    prompt: "",
    availableActions: [],
    active: [],
    forceSwitch: [],
    teamPreview: false,
    rqid: 0,
    side: {
        pokemon: [],
    },
};

export const EMPTY_PENDING_TARGET: ConcretePendingTarget = {
    moveIndex: -1,
    targets: [],
};

const EMPTY_ACTIVE_MOVE: ConcreteActiveMove = {
    move: "", id: "", pp: 0, maxpp: 0,
    target: "",
    disabled: false,
};

function cleanText(value: string, fallback: string): string {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : fallback;
}

function hasRequestPayload(request: SimulatorRequest): boolean {
    return Object.keys(request).length > 0;
}

function findActivePartyIndexFromRequest(choices: OnlineBattleChoicesSlice): number {
    for (const [reqIdx, mappedPartyIdx] of choices.activePartyIndexByRequest.entries()) {
        if (reqIdx >= 0 && reqIdx < choices.partyRequests.length && choices.partyRequests[reqIdx].active) {
            return mappedPartyIdx;
        }
    }
    return -1;
}

function buildTargetSelectionMove(name: string, index: number): BattleMove {
    return {
        id: `target-${index}`,
        name,
        type: "normal",
        category: "status",
        power: 0,
        accuracy: 100,
        priority: 0,
        target: "normal",
        pp: 1,
        maxPp: 1,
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
        disabled: false,
        description: "Selecionar este alvo.",
    };
}

function resolveTurnMessage(params: {
    phase: OnlineBattleViewModel["phase"];
    rawMessage: string;
    choiceError: string;
    activeName: string;
    moveName: string;
}): string {
    const {
        phase,
        rawMessage,
        choiceError,
        activeName,
        moveName,
    } = params;

    if (phase === "finished") return rawMessage;
    if (choiceError.trim().length > 0) return choiceError;
    if (phase === "switching") return battlePrompts.switch(activeName);
    if (phase === "waiting") return battlePrompts.waiting;
    if (phase === "targeting") return battlePrompts.target(moveName);
    if (phase === "choosing") return battlePrompts.move(activeName);
    return rawMessage;
}

export function buildOnlineBattleViewModel(params: {
    battleState: HudState;
    request: SimulatorRequest;
    baseSelf: BattleCombatant[];
    baseFoe: BattleCombatant[];
    choices: OnlineBattleChoicesSlice;
    submitted: boolean;
}): OnlineBattleViewModel {
    const { battleState, request, baseSelf, baseFoe, choices, submitted } = params;

    const selfSum = battleState.playerParty;
    const foeSum = battleState.enemyParty;

    const reqActive = submitted ? -1 : findActivePartyIndexFromRequest(choices);
    const hasReqActive = reqActive >= 0;

    const selfActiveList = battleState.playerActiveIndexes;
    const foeActiveList = battleState.enemyActiveIndexes;

    const fallbackSelfIdx = selfActiveList.length > 0 ? selfActiveList[0] : 0;
    const fallbackFoeIdx = foeActiveList.length > 0 ? foeActiveList[0] : 0;

    const selfIdx = hasReqActive ? reqActive : fallbackSelfIdx;
    const foeIdx = fallbackFoeIdx;

    const condByIdx = new Map<number, string>();
    for (const [reqIdx, partyIdx] of choices.activePartyIndexByRequest.entries()) {
        if (submitted) break;
        if (reqIdx >= 0 && reqIdx < choices.partyRequests.length) {
            const reqItem = choices.partyRequests[reqIdx];
            if (reqItem.condition.trim().length > 0) {
                condByIdx.set(partyIdx, reqItem.condition);
            }
        }
    }

    const selfParty = mapParty({
        base: baseSelf,
        summary: selfSum,
        activeIdx: selfIdx,
        hpFallback: battleState.playerHp,
        maxHpFallback: battleState.playerMaxHp,
        condByIdx,
    });

    const foeParty = mapParty({
        base: baseFoe,
        summary: foeSum,
        activeIdx: foeIdx,
        hpFallback: battleState.enemyHp,
        maxHpFallback: battleState.enemyMaxHp,
        condByIdx: new Map(),
    });

    const activeSelf =
        selfIdx >= 0 && selfIdx < selfParty.length
            ? selfParty[selfIdx]
            : selfParty.length > 0
              ? selfParty[0]
              : EMPTY_COMBATANT;
    const activeFoe =
        foeIdx >= 0 && foeIdx < foeParty.length
            ? foeParty[foeIdx]
            : foeParty.length > 0
              ? foeParty[0]
              : EMPTY_COMBATANT;

    const isBattleFinished = choices.isFinished || battleState.phase === "finished";
    // A fainted doubles slot can remain on the field with a pass choice.
    const switching = !isBattleFinished && hasRequestPayload(request) && !submitted &&
        choices.canChoose && choices.switchMenuVisible;
    const forced = switching && choices.isForceSwitch;
    const voluntary = switching && !forced;
    const canCancel = voluntary && choices.canCancelSwitch;
    const hasPendingTarget = choices.pendingTarget.targets.length > 0;

    const { stage: phase, locked } = resolveOnlineTurnStage({
        battlePhase: battleState.phase,
        request,
        isFinished: choices.isFinished,
        alreadySubmitted: submitted,
        canChoose: choices.canChoose,
        hasPendingTarget,
        isSwitching: switching,
    });

    const switchOptions = switching
        ? buildSwitchOptions(selfParty, choices.activePartyIndexes, choices.switchSlots)
        : [];

    const activeName = cleanText(
        choices.currentPokemonName,
        cleanText(activeSelf.name, "Pokémon")
    );
    const rawMessage = cleanText(battleState.message, "Batalha em andamento...");
    const targetedMove =
        choices.pendingTarget.moveIndex >= 0 &&
        choices.pendingTarget.moveIndex < choices.activeMoves.length
            ? choices.activeMoves[choices.pendingTarget.moveIndex]
            : EMPTY_ACTIVE_MOVE;
    const moveName = hasPendingTarget ? targetedMove.move : "";

    const message = resolveTurnMessage({
        phase,
        rawMessage,
        choiceError: choices.choiceError,
        activeName,
        moveName,
    });

    return {
        selfParty,
        foeParty,
        selfSum,
        foeSum,
        selfIdx,
        foeIdx,
        activeSelf,
        activeFoe,
        canCancel,
        switchOptions,
        phase,
        locked,
        message,
    };
}

export function buildDisplayMoves(params: {
    phase: OnlineBattleViewModel["phase"];
    locked: boolean;
    pendingTarget: ConcretePendingTarget;
    activeMoves: ConcreteActiveMove[];
    generation: number;
    activeSelfMoves: BattleMove[];
}): BattleMove[] {
    const {
        phase,
        locked,
        pendingTarget,
        activeMoves,
        generation,
        activeSelfMoves,
    } = params;

    if (phase === "targeting" && pendingTarget.targets.length > 0) {
        const targetMoves: BattleMove[] = [];
        for (let index = 0; index < pendingTarget.targets.length; index += 1) {
            const target = pendingTarget.targets[index];
            targetMoves.push(
                buildTargetSelectionMove(cleanText(target.name, `Alvo ${index + 1}`), index)
            );
        }
        return targetMoves;
    }

    if (!locked && activeMoves.length > 0) {
        const moves: BattleMove[] = [];
        for (let i = 0; i < activeMoves.length; i += 1) {
            const move = activeMoves[i];
            moves.push(
                getBattleMoveForGeneration(generation, {
                    move: move.move,
                    target: move.target,
                    disabled: move.disabled,
                    id: move.id,
                    pp: move.pp,
                    maxpp: move.maxpp,
                })
            );
        }
        return moves;
    }

    return activeSelfMoves;
}