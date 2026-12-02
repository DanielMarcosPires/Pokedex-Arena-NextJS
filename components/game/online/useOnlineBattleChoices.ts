import { useEffect, useMemo, useRef, useState } from "react";
import type { BattleCombatant } from "@/game/battle/BattleStats";
import type { HudState } from "@/components/game/battle-hud/types";
import type {
    SimulatorRequest,
    SimulatorRequestedMove,
} from "@/game/battle/pokemonShowdownSimulator";
import {
    getNickname,
    getRequestedMemberIndex,
    getTargets,
    isRequestMemberAvailable,
    summaryFallbackAlive,
    type ChoiceTarget,
} from "./onlineBattleRenderAdapter";

interface UseOnlineBattleChoicesParams {
    request: SimulatorRequest | null;
    ownParty: BattleCombatant[];
    battleState: HudState;
    onSubmitChoice: (choice: string) => Promise<void>;
}

const SPREAD_OR_SELF_TARGETS = new Set([
    "self",
    "allAdjacent",
    "allAdjacentFoes",
    "allySide",
    "foeSide",
    "all",
]);

function createInitialChoices(request: SimulatorRequest | null): Array<string | null> {
    const count = Math.max(
        request?.active?.length ?? 0,
        request?.forceSwitch?.length ?? 0
    );
    return Array.from({ length: count }, (_, index) =>
        request?.forceSwitch && !request.forceSwitch[index] ? "pass" : null
    );
}

export function useOnlineBattleChoices({
    request,
    ownParty,
    battleState,
    onSubmitChoice,
}: UseOnlineBattleChoicesParams) {
    const submittedRequestRef = useRef<SimulatorRequest | null>(null);

    const [choiceState, setChoiceState] = useState<{
        request: SimulatorRequest | null;
        choices: Array<string | null>;
    }>({ request: null, choices: [] });

    const choices =
        choiceState.request === request
            ? choiceState.choices
            : createInitialChoices(request);

    const [pendingTargetState, setPendingTargetState] = useState<{
        request: SimulatorRequest | null;
        value: {
            slot: number;
            moveIndex: number;
            targets: ChoiceTarget[];
        } | null;
    }>({ request: null, value: null });

    const pendingTarget =
        pendingTargetState.request === request ? pendingTargetState.value : null;

    const [manualSwitchState, setManualSwitchState] = useState<{
        request: SimulatorRequest | null;
        slot: number | null;
    }>({ request: null, slot: null });

    const manualSwitchSlot =
        manualSwitchState.request === request ? manualSwitchState.slot : null;

    const [choiceErrorState, setChoiceErrorState] = useState<{
        request: SimulatorRequest | null;
        error: string | null;
    }>({ request: null, error: null });

    const choiceError =
        choiceErrorState.request === request ? choiceErrorState.error : null;

    const [submittedState, setSubmittedState] = useState<{
        request: SimulatorRequest | null;
        submitting: boolean;
    }>({ request: null, submitting: false });

    const submittedForRequest =
        submittedState.request === request || submittedRequestRef.current === request
            ? request
            : null;
    const submitting =
        submittedState.request === request ? submittedState.submitting : false;

    useEffect(() => {
        if (!request) {
            setPendingTargetState({ request: null, value: null });
            setManualSwitchState({ request: null, slot: null });
            return;
        }

        if (submittedRequestRef.current && submittedRequestRef.current !== request) {
            submittedRequestRef.current = null;
        }
    }, [request]);

    const hasForcedSwitch = Boolean(request?.forceSwitch?.some(Boolean));
    const switchOnly = Boolean(
        request?.forceSwitch && (!request.active?.length || hasForcedSwitch)
    );
    const slotCount = Math.max(
        request?.active?.length ?? 0,
        request?.forceSwitch?.length ?? 0
    );
    const partyRequests = useMemo(() => request?.side?.pokemon ?? [], [request]);

    const activePartyIndexByRequest = useMemo(() => {
        const unused = new Set(ownParty.map((_, index) => index));
        const byRequest = new Map<number, number>();
        partyRequests.forEach((member, requestIndex) => {
            const partyIndex = getRequestedMemberIndex(
                member,
                ownParty,
                unused,
                battleState.playerActiveIndexes
            );
            if (partyIndex === undefined) return;
            byRequest.set(requestIndex, partyIndex);
            unused.delete(partyIndex);
        });
        return byRequest;
    }, [ownParty, partyRequests, battleState.playerActiveIndexes]);

    const usedSwitchIndexes = useMemo(
        () =>
            choices
                .filter(
                    (choice): choice is string =>
                        choice?.startsWith("switch ") ?? false
                )
                .map(
                    (choice) =>
                        Number.parseInt(choice.slice("switch ".length), 10) - 1
                ),
        [choices]
    );

    const activePartyIndexes = useMemo(() => {
        const activeIndexes = new Set<number>();
        let hasMappedRequestActive = false;

        for (const [requestIndex, partyIndex] of activePartyIndexByRequest.entries()) {
            if (partyRequests[requestIndex]?.active) {
                activeIndexes.add(partyIndex);
                hasMappedRequestActive = true;
            }
        }

        if (!hasMappedRequestActive && partyRequests.length === 0) {
            for (const index of battleState.playerActiveIndexes) {
                activeIndexes.add(index);
            }
        }

        return activeIndexes;
    }, [activePartyIndexByRequest, partyRequests, battleState.playerActiveIndexes]);

    const availableSwitchIndexes = useMemo(
        () =>
            ownParty.flatMap((member, index) => {
                const requestEntry = [...activePartyIndexByRequest.entries()].find(
                    ([, partyIndex]) => partyIndex === index
                );
                const requestedMember = requestEntry
                    ? partyRequests[requestEntry[0]]
                    : undefined;
                const isActive =
                    activePartyIndexes.has(index) || Boolean(requestedMember?.active);
                const isAlive = requestedMember
                    ? isRequestMemberAvailable(requestedMember.condition)
                    : summaryFallbackAlive(battleState.playerParty, index, member);
                return isAlive &&
                    !isActive &&
                    !usedSwitchIndexes.includes(index)
                    ? [index]
                    : [];
            }),
        [
            ownParty,
            activePartyIndexByRequest,
            partyRequests,
            battleState.playerParty,
            activePartyIndexes,
            usedSwitchIndexes,
        ]
    );

    function setPendingTarget(
        value: {
            slot: number;
            moveIndex: number;
            targets: ChoiceTarget[];
        } | null
    ): void {
        setPendingTargetState({ request, value });
    }

    function setManualSwitchSlot(slot: number | null): void {
        setManualSwitchState({ request, slot });
    }

    const currentSlot = choices.findIndex((choice) => choice === null);
    const activeMoves = request?.active?.[currentSlot]?.moves ?? [];
    const currentRequestedMember = partyRequests.filter(
        (member) => member.active
    )[currentSlot];
    const currentPokemonName = currentRequestedMember
        ? getNickname(currentRequestedMember.ident)
        : "Pokémon";

    async function submitChoiceValue(value: string) {
        if (
            !request ||
            submittedState.request === request ||
            submittedRequestRef.current === request
        ) {
            return;
        }
        submittedRequestRef.current = request;
        setSubmittedState({ request, submitting: true });
        setChoiceErrorState({ request, error: null });
        try {
            await onSubmitChoice(value);
            setSubmittedState({ request, submitting: false });
        } catch (error) {
            submittedRequestRef.current = null;
            setSubmittedState({ request: null, submitting: false });
            setChoiceErrorState({
                request,
                error:
                    error instanceof Error
                        ? error.message
                        : "Não foi possível enviar a sua escolha.",
            });
        }
    }

    async function submitIfComplete(nextChoices: Array<string | null>) {
        if (
            nextChoices.length === 0 ||
            nextChoices.some((choice) => choice === null)
        ) {
            return;
        }
        await submitChoiceValue(nextChoices.join(", "));
    }

    const teamPreview = Boolean(request?.teamPreview);

    useEffect(() => {
        if (
            !request ||
            !teamPreview ||
            submittedState.request === request ||
            submittedRequestRef.current === request
        ) {
            return;
        }
        const defaultTeamChoice = choices.length
            ? choices
            : [`team ${ownParty.map((_, index) => index + 1).join("")}`];
        if (defaultTeamChoice.some((choice) => choice === null)) return;
        void submitChoiceValue(defaultTeamChoice.join(", "));
    }, [request, teamPreview, choices, ownParty, submittedState.request]);

    function setChoice(slot: number, value: string) {
        const next = [...choices];
        next[slot] = value;
        setChoiceState({ request, choices: next });
        void submitIfComplete(next);
    }

    const isFinished = battleState.phase === "finished";
    const isExecuting = battleState.phase === "executing";
    const alreadySubmittedCurrentRequest =
        Boolean(request) &&
        (submitting ||
            submittedForRequest === request ||
            submittedRequestRef.current === request);

    const hasPendingRequestChoice =
        Boolean(request) &&
        !teamPreview &&
        slotCount > 0 &&
        currentSlot >= 0 &&
        !alreadySubmittedCurrentRequest;

    const canChoose =
        !isFinished &&
        (!isExecuting || switchOnly || hasForcedSwitch) &&
        hasPendingRequestChoice;

    const switchMenuVisible =
        !teamPreview &&
        !isFinished &&
        (!isExecuting || switchOnly || hasForcedSwitch) &&
        hasPendingRequestChoice &&
        (manualSwitchSlot !== null || switchOnly || hasForcedSwitch);

    const canPassSwitch =
        (switchOnly || hasForcedSwitch) &&
        availableSwitchIndexes.length === 0 &&
        currentSlot >= 0;
    const canCancelSwitch =
        manualSwitchSlot !== null && !switchOnly && !hasForcedSwitch;

    const currentActiveRequestIndex =
        currentSlot >= 0
            ? partyRequests
                  .map((member, index) => (member.active ? index : -1))
                  .filter((index) => index >= 0)[currentSlot]
            : undefined;
    const activePartyIndex =
        currentActiveRequestIndex === undefined
            ? undefined
            : activePartyIndexByRequest.get(currentActiveRequestIndex);

    function handleMove(move: SimulatorRequestedMove, moveIndex: number) {
        if (!canChoose) return;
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

        setChoice(currentSlot, `move ${moveIndex + 1}`);
    }

    function handleSwitch(partyIndex: number) {
        if (
            !canChoose ||
            currentSlot < 0 ||
            usedSwitchIndexes.includes(partyIndex)
        ) {
            return;
        }
        const member = ownParty[partyIndex];
        const requestEntry = [...activePartyIndexByRequest.entries()].find(
            ([, index]) => index === partyIndex
        );
        const requestIndex = requestEntry?.[0];
        const requestedMember =
            requestIndex === undefined ? undefined : partyRequests[requestIndex];

        if (activePartyIndexes.has(partyIndex) || requestedMember?.active) {
            return;
        }

        const isAlive = requestedMember
            ? isRequestMemberAvailable(requestedMember.condition)
            : summaryFallbackAlive(battleState.playerParty, partyIndex, member);
        if (!member || !isAlive) return;

        const targetRequestIndex =
            requestIndex !== undefined ? requestIndex : partyIndex;
        if (partyRequests[targetRequestIndex]?.active) {
            return;
        }

        const simulatorSlotNumber = targetRequestIndex + 1;
        setChoice(currentSlot, `switch ${simulatorSlotNumber}`);
        setManualSwitchSlot(null);
    }

    return {
        choices,
        currentSlot,
        activeMoves,
        activePartyIndex,
        currentPokemonName,
        pendingTarget,
        setPendingTarget,
        manualSwitchSlot,
        setManualSwitchSlot,
        choiceError,
        submittedForRequest,
        submitting,
        teamPreview,
        switchOnly,
        hasForcedSwitch,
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