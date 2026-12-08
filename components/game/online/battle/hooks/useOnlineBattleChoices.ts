import { getRequestKind } from "@/game/battle/turn/requestChoices";
import { useEffect, useMemo, useRef, useState } from "react";
import type { BattleCombatant } from "@/game/battle/BattleStats";
import type { HudState } from "@/components/game/battle-hud/types";
import type {
    SimulatorRequest,
    SimulatorRequestedMove,
} from "@/game/battle/pokemonShowdownSimulator";
import { getTargets, type ChoiceTarget } from "../requests/showdownRequestTargets";
import {
    createInitialChoices,
    formatChoicesPayload,
    getUsedSwitchIndexes,
    hasCompleteChoices,
} from "../requests/onlineChoiceSubmission";
import {
    getCurrentActivePokemonName,
    mapRequestPartyIndexes,
    resolveActivePartyIndexes,
    resolveSwitchRequestSlot,
} from "../requests/onlinePartyRequestMapping";

interface UseOnlineBattleChoicesParams {
    request: SimulatorRequest;
    ownParty: BattleCombatant[];
    battleState: HudState;
    onSubmitChoice: (choice: string) => Promise<void>;
}

interface PendingTargetState {
    slot: number;
    moveIndex: number;
    targets: ChoiceTarget[];
}

const EMPTY_PENDING_TARGET: PendingTargetState = {
    slot: -1,
    moveIndex: -1,
    targets: [],
};

const SPREAD_OR_SELF_TARGETS = new Set([
    "self",
    "allAdjacent",
    "allAdjacentFoes",
    "allySide",
    "foeSide",
    "all",
]);

function isSameRequest(
    first: SimulatorRequest,
    second: SimulatorRequest
): boolean {
    return first === second || (first.rqid > 0 && first.rqid === second.rqid);
}

export function useOnlineBattleChoices({
    request,
    ownParty,
    battleState,
    onSubmitChoice,
}: UseOnlineBattleChoicesParams) {
    const submittedRequestRef = useRef<SimulatorRequest>(request);
    const hasSubmittedRef = useRef<boolean>(false);

    const [choiceState, setChoiceState] = useState<{
        request: SimulatorRequest;
        choices: string[];
    }>({
        request,
        choices: createInitialChoices(request),
    });

    const choices = isSameRequest(choiceState.request, request)
        ? choiceState.choices
        : createInitialChoices(request);

    const [pendingTargetState, setPendingTargetState] = useState<{
        request: SimulatorRequest;
        value: PendingTargetState;
    }>({
        request,
        value: EMPTY_PENDING_TARGET,
    });

    const rawPendingTarget = isSameRequest(pendingTargetState.request, request)
        ? pendingTargetState.value
        : EMPTY_PENDING_TARGET;

    const pendingTarget =
        rawPendingTarget.slot >= 0 && rawPendingTarget.moveIndex >= 0
            ? rawPendingTarget
            : EMPTY_PENDING_TARGET;

    const [manualSwitchState, setManualSwitchState] = useState<{
        request: SimulatorRequest;
        slot: number;
    }>({
        request,
        slot: -1,
    });

    const manualSwitchSlot = isSameRequest(manualSwitchState.request, request)
        ? manualSwitchState.slot
        : -1;

    const [choiceErrorState, setChoiceErrorState] = useState<{
        request: SimulatorRequest;
        error: string;
    }>({
        request,
        error: "",
    });

    const choiceError = isSameRequest(choiceErrorState.request, request)
        ? choiceErrorState.error
        : "";

    const [submittedState, setSubmittedState] = useState<{
        request: SimulatorRequest;
        submitting: boolean;
    }>({
        request,
        submitting: false,
    });

    const submittedForRequest =
        (hasSubmittedRef.current && isSameRequest(submittedRequestRef.current, request)) ||
        (hasSubmittedRef.current && isSameRequest(submittedState.request, request))
            ? request
            : ({} as SimulatorRequest);

    const submitting = isSameRequest(submittedState.request, request)
        ? submittedState.submitting
        : false;

    useEffect(() => {
        if (
            hasSubmittedRef.current &&
            !isSameRequest(submittedRequestRef.current, request)
        ) {
            hasSubmittedRef.current = false;
            submittedRequestRef.current = request;
        }
    }, [request]);

    const slotCount = Math.max(
        request.active ? request.active.length : 0,
        request.forceSwitch ? request.forceSwitch.length : 0
    );
    const kind = getRequestKind(request);
    const isForceSwitch = kind === "switch";
    const partyRequests = useMemo(() => request.side?.pokemon ?? [], [request]);

    const activePartyIndexByRequest = useMemo(
        () => mapRequestPartyIndexes(ownParty, partyRequests, battleState.enemyActiveIndexes),
        [ownParty, partyRequests, battleState.enemyActiveIndexes]
    );

    const usedSwitchIndexes = useMemo(() => getUsedSwitchIndexes(choices), [choices]);

    const activePartyIndexes = useMemo(
        () =>
            resolveActivePartyIndexes({
                activePartyIndexByRequest,
                partyRequests,
                playerActiveIndexes: battleState.enemyActiveIndexes,
            }),
        [activePartyIndexByRequest, partyRequests, battleState.enemyActiveIndexes]
    );

    function setPendingTarget(value: PendingTargetState): void {
        setPendingTargetState({ request, value });
    }

    function setManualSwitchSlot(slot: number): void {
        setManualSwitchState({ request, slot });
    }

    const currentSlot = choices.findIndex((choice) => choice.trim().length === 0);
    const currentPokemonName = getCurrentActivePokemonName(partyRequests, currentSlot);

    async function submitChoiceValue(value: string) {
        const alreadySent =
            submitting ||
            (hasSubmittedRef.current && isSameRequest(submittedRequestRef.current, request));
        if (alreadySent) {
            return;
        }

        hasSubmittedRef.current = true;
        submittedRequestRef.current = request;
        setSubmittedState({ request, submitting: true });
        setChoiceErrorState({ request, error: "" });

        try {
            await onSubmitChoice(value);
            setSubmittedState({ request, submitting: false });
        } catch (error: unknown) {
            hasSubmittedRef.current = false;
            submittedRequestRef.current = request;
            setChoiceState({ request, choices: createInitialChoices(request) });
            setSubmittedState({ request, submitting: false });
            setChoiceErrorState({
                request,
                error:
                    error instanceof Error
                        ? error.message
                        : "Não foi possível enviar a sua escolha.",
            });
        }
    }

    async function submitIfComplete(nextChoices: string[]) {
        if (!hasCompleteChoices(nextChoices)) return;
        await submitChoiceValue(formatChoicesPayload(nextChoices));
    }

    const teamPreview = kind === "teamPreview";

    useEffect(() => {
        if (
            !teamPreview ||
            submitting ||
            (hasSubmittedRef.current && isSameRequest(submittedRequestRef.current, request))
        ) {
            return;
        }
        const defaultTeamChoice =
            choices.length > 0
                ? choices
                : [`team ${ownParty.map((_, index) => index + 1).join("")}`];
        if (!hasCompleteChoices(defaultTeamChoice)) return;
        void submitChoiceValue(formatChoicesPayload(defaultTeamChoice));
    }, [request, teamPreview, choices, ownParty, submitting]);

    function setChoice(slot: number, value: string) {
        if (slot < 0 || slot >= choices.length) return;
        const next = [...choices];
        next[slot] = value;
        setChoiceState({ request, choices: next });
        void submitIfComplete(next);
    }

    const isFinished = battleState.phase === "finished";
    const isExecuting = battleState.phase === "executing";
    const alreadySubmittedCurrentRequest =
        submitting ||
        (hasSubmittedRef.current && isSameRequest(submittedRequestRef.current, request));

    const hasPendingRequestChoice =
        (kind === "move" || kind === "switch") &&
        slotCount > 0 &&
        currentSlot >= 0 &&
        !alreadySubmittedCurrentRequest;

    const canChoose =
        !isFinished &&
        hasPendingRequestChoice &&
        (!isExecuting || isForceSwitch || Boolean(request.active?.length));

    const activeMoves = canChoose ? (request.active?.[currentSlot]?.moves ?? []) : [];

    const switchMenuVisible = canChoose && (manualSwitchSlot >= 0 || isForceSwitch);
    const canPassSwitch = false;
    const canCancelSwitch = manualSwitchSlot >= 0 && !isForceSwitch;

    let currentActiveRequestIndex = -1;
    if (currentSlot >= 0) {
        let activeSeen = 0;
        for (let index = 0; index < partyRequests.length; index++) {
            if (partyRequests[index]?.active) {
                if (activeSeen === currentSlot) {
                    currentActiveRequestIndex = index;
                    break;
                }
                activeSeen++;
            }
        }
    }

    const activePartyIndex =
        currentActiveRequestIndex < 0
            ? -1
            : (activePartyIndexByRequest.get(currentActiveRequestIndex) ?? -1);

    function handleMove(move: SimulatorRequestedMove, moveIndex: number) {
        if (!canChoose || currentSlot < 0) return;
        const isSpreadOrSelfTarget = SPREAD_OR_SELF_TARGETS.has(move.target);
        const targets = getTargets(
            move.target,
            currentSlot,
            partyRequests,
            activePartyIndexByRequest,
            battleState.playerParty,
            battleState.playerActiveIndexes
        );
        if (!isSpreadOrSelfTarget && targets.length > 1) {
            setPendingTarget({ slot: currentSlot, moveIndex, targets });
            return;
        }

        const target = !isSpreadOrSelfTarget && targets.length === 1 ? targets[0] : undefined;
        setChoice(currentSlot, `move ${moveIndex + 1}${target && target.choice !== 0 ? ` ${target.choice}` : ""}`);
    }

    function handleSwitch(partyIndex: number) {
        const canPerformSwitch =
            canChoose || (isForceSwitch && !isFinished && currentSlot >= 0);
        if (!canPerformSwitch || currentSlot < 0) return;

        const simulatorSlotNumber = resolveSwitchRequestSlot({
            partyIndex,
            ownParty,
            partyRequests,
            activePartyIndexByRequest,
            activePartyIndexes,
            usedSwitchIndexes,
            playerPartySummary: battleState.enemyParty,
        });

        if (simulatorSlotNumber === null) return;

        setManualSwitchSlot(-1);
        setChoice(currentSlot, `switch ${simulatorSlotNumber}`);
    }

    return {
        choices,
        currentSlot,
        activeMoves,
        activePartyIndex,
        currentPokemonName,
        isForceSwitch,
        pendingTarget:
            pendingTarget.slot >= 0 && pendingTarget.moveIndex >= 0
                ? pendingTarget
                : EMPTY_PENDING_TARGET,
        setPendingTarget,
        manualSwitchSlot,
        setManualSwitchSlot,
        choiceError,
        submittedForRequest,
        submitting,
        teamPreview,
        isFinished,
        canChoose,
        switchMenuVisible,
        canPassSwitch,
        canCancelSwitch,
        activePartyIndexes,
        usedSwitchIndexes,
        partyRequests,
        activePartyIndexByRequest,
        setChoice,
        handleMove,
        handleSwitch,
    };
}