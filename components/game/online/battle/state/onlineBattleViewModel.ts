import type { BattleCombatant, PartySlotSummary } from "@/game/battle/BattleStats";
import type { BattleSwitchOption } from "@/game/battle/BattleRenderer";
import type { BattleMove } from "@/game/battle/BattleRules";
import {
    getBattleMoveForGeneration,
    type SimulatorRequest,
} from "@/game/battle/pokemonShowdownSimulator";
import type { HudState } from "@/components/game/battle-hud/types";
import { isRequestMemberAvailable, summaryFallbackAlive } from "../adapters/onlineBattleRenderAdapter";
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
    target: string;
    disabled: boolean;
}

export interface ConcretePartyRequestItem {
    active: boolean;
    condition: string;
}

export interface OnlineBattleChoicesSlice {
    submitting: boolean;
    submittedForRequest: SimulatorRequest;
    activePartyIndexByRequest: Map<number, number>;
    activePartyIndexes: Set<number>;
    partyRequests: ConcretePartyRequestItem[];
    isForceSwitch: boolean;
    isFinished: boolean;
    canChoose: boolean;
    switchMenuVisible: boolean;
    canCancelSwitch: boolean;
    usedSwitchIndexes: number[];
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

const EMPTY_PARTY_REQUEST_ITEM: ConcretePartyRequestItem = {
    active: false,
    condition: "",
};

const EMPTY_ACTIVE_MOVE: ConcreteActiveMove = {
    move: "",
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

function hasIndex(list: readonly number[], targetIndex: number): boolean {
    for (let i = 0; i < list.length; i += 1) {
        if (list[i] === targetIndex) {
            return true;
        }
    }
    return false;
}

function findRequestItemForPartyIndex(
    choices: OnlineBattleChoicesSlice,
    partyIndex: number
): ConcretePartyRequestItem | undefined {
    for (const [reqIdx, mappedPartyIdx] of choices.activePartyIndexByRequest.entries()) {
        if (mappedPartyIdx === partyIndex && reqIdx >= 0 && reqIdx < choices.partyRequests.length) {
            return choices.partyRequests[reqIdx];
        }
    }
    return undefined;
}

function findActivePartyIndexFromRequest(choices: OnlineBattleChoicesSlice): number {
    for (const [reqIdx, mappedPartyIdx] of choices.activePartyIndexByRequest.entries()) {
        if (reqIdx >= 0 && reqIdx < choices.partyRequests.length && choices.partyRequests[reqIdx].active) {
            return mappedPartyIdx;
        }
    }
    return -1;
}

function hasUnavailableActiveRequest(partyRequests: readonly ConcretePartyRequestItem[]): boolean {
    for (let i = 0; i < partyRequests.length; i += 1) {
        const item = partyRequests[i];
        if (item.active && !isRequestMemberAvailable(item.condition)) {
            return true;
        }
    }
    return false;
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

function buildSwitchOptions(params: {
    switching: boolean;
    selfParty: BattleCombatant[];
    selfSum: PartySlotSummary[];
    choices: OnlineBattleChoicesSlice;
    submitted: boolean;
}): BattleSwitchOption[] {
    const { switching, selfParty, selfSum, choices, submitted } = params;
    if (!switching) return [];

    const options: BattleSwitchOption[] = [];

    for (let idx = 0; idx < selfParty.length; idx += 1) {
        const member = selfParty[idx];
        const matchedReq = findRequestItemForPartyIndex(choices, idx);
        const hasReqItem = matchedReq !== undefined;
        const reqItem = matchedReq !== undefined ? matchedReq : EMPTY_PARTY_REQUEST_ITEM;
        const active = choices.activePartyIndexes.has(idx) || (hasReqItem && reqItem.active);
        const memberHp = member.hp > 0 ? member.hp : 0;
        const alive = hasReqItem
            ? isRequestMemberAvailable(reqItem.condition)
            : summaryFallbackAlive(selfSum, idx, member) && memberHp > 0;
        const used = hasIndex(choices.usedSwitchIndexes, idx);

        options.push({
            partyIndex: idx,
            name: cleanText(member.name, "Pokémon"),
            hp: alive ? memberHp : 0,
            maxHp: member.maxHp,
            fainted: !alive,
            active,
            disabled: active || !alive || used || submitted,
        });
    }

    return options;
}

function resolveTurnMessage(params: {
    phase: OnlineBattleViewModel["phase"];
    rawMessage: string;
    choiceError: string;
    forced: boolean;
    voluntary: boolean;
    submitted: boolean;
    activeName: string;
    moveName: string;
    isGuest: boolean;
}): string {
    const {
        phase,
        rawMessage,
        choiceError,
        forced,
        voluntary,
        submitted,
        activeName,
        moveName,
        isGuest,
    } = params;

    if (phase === "finished") return rawMessage;
    if (choiceError.trim().length > 0) return choiceError;
    if (forced) {
        return `O Pokémon ativo desmaiou. Escolhe quem entra no lugar de ${activeName}.`;
    }
    if (voluntary) return `Escolhe quem entra no lugar de ${activeName}.`;
    if (submitted) return "A aguardar a escolha do adversário...";
    if (phase === "targeting") {
        return `Escolhe o alvo para ${moveName.length > 0 ? moveName : "o golpe"}.`;
    }
    if (phase === "choosing") {
        return isGuest
            ? `[Controle Convidado] O que ${activeName} vai fazer?`
            : `O que ${activeName} vai fazer?`;
    }
    if (phase === "waiting") return "A aguardar o outro jogador...";
    return rawMessage;
}

export function buildOnlineBattleViewModel(params: {
    isGuest: boolean;
    battleState: HudState;
    request: SimulatorRequest;
    baseSelf: BattleCombatant[];
    baseFoe: BattleCombatant[];
    choices: OnlineBattleChoicesSlice;
    submitted: boolean;
}): OnlineBattleViewModel {
    const { isGuest, battleState, request, baseSelf, baseFoe, choices, submitted } = params;

    const selfSum = isGuest ? battleState.enemyParty : battleState.playerParty;
    const foeSum = isGuest ? battleState.playerParty : battleState.enemyParty;

    const reqActive = findActivePartyIndexFromRequest(choices);
    const hasReqActive = reqActive >= 0;

    const selfActiveList = isGuest
        ? battleState.enemyActiveIndexes
        : battleState.playerActiveIndexes;
    const foeActiveList = isGuest
        ? battleState.playerActiveIndexes
        : battleState.enemyActiveIndexes;

    const fallbackSelfIdx = selfActiveList.length > 0 ? selfActiveList[0] : 0;
    const fallbackFoeIdx = foeActiveList.length > 0 ? foeActiveList[0] : 0;

    const selfIdx = hasReqActive ? reqActive : fallbackSelfIdx;
    const foeIdx = fallbackFoeIdx;

    const condByIdx = new Map<number, string>();
    for (const [reqIdx, partyIdx] of choices.activePartyIndexByRequest.entries()) {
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
        hpFallback: isGuest ? battleState.enemyHp : battleState.playerHp,
        maxHpFallback: isGuest ? battleState.enemyMaxHp : battleState.playerMaxHp,
        condByIdx,
    });

    const foeParty = mapParty({
        base: baseFoe,
        summary: foeSum,
        activeIdx: foeIdx,
        hpFallback: isGuest ? battleState.playerHp : battleState.enemyHp,
        maxHpFallback: isGuest ? battleState.playerMaxHp : battleState.enemyMaxHp,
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

    const activeHp = activeSelf.currentHp > 0 ? activeSelf.currentHp : activeSelf.hp;
    const ko =
        choices.isForceSwitch ||
        hasUnavailableActiveRequest(choices.partyRequests) ||
        activeHp <= 0;

    const isBattleFinished = choices.isFinished || battleState.phase === "finished";
    const hasActiveRequest = !isBattleFinished && hasRequestPayload(request) && !submitted;
    const forced = hasActiveRequest && ko;
    const voluntary =
        hasActiveRequest && !ko && choices.canChoose && choices.switchMenuVisible;
    const switching = forced || voluntary;
    const canCancel = voluntary && choices.canCancelSwitch;
    const hasPendingTarget = choices.pendingTarget.targets.length > 0;

    const { stage: phase, locked } = resolveOnlineTurnStage({
        isGuest,
        battlePhase: battleState.phase,
        request,
        isFinished: choices.isFinished,
        alreadySubmitted: submitted,
        canChoose: choices.canChoose,
        hasPendingTarget,
        isSwitching: switching,
    });

    const switchOptions = buildSwitchOptions({
        switching,
        selfParty,
        selfSum,
        choices,
        submitted,
    });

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
        forced,
        voluntary,
        submitted,
        activeName,
        moveName,
        isGuest,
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
    fallbackMoves: BattleMove[];
    isGuest: boolean;
}): BattleMove[] {
    const {
        phase,
        locked,
        pendingTarget,
        activeMoves,
        generation,
        activeSelfMoves,
        fallbackMoves,
        isGuest,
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
                    id: "",
                    pp: 0,
                    maxpp: 0,
                })
            );
        }
        return moves;
    }

    if (isGuest) return activeSelfMoves;
    if (activeSelfMoves.length > 0) return activeSelfMoves;
    return fallbackMoves;
}