import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BattleCombatant } from "@/game/battle/BattleStats";
import type { HudState } from "@/components/game/battle-hud/types";
import type {
    SimulatorRequest,
} from "@/game/battle/pokemonShowdownSimulator";
import { getTargets, type ChoiceTarget } from "../requests/showdownRequestTargets";
import {
    createInitialChoices,
    formatChoicesPayload,
    availableSwitches,
    getRequestKind,
    isLockedMoveRequest,
    hasCompleteChoices,
} from "@/game/battle/turn/requestChoices";
import {
    getCurrentActivePokemonName,
    mapRequestPartyIndexes,
    resolveActivePartyIndexes,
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

function initialTurn(request: SimulatorRequest) {
    return {
        request,
        choices: createInitialChoices(request),
        pendingTarget: EMPTY_PENDING_TARGET,
        manualSwitchSlot: -1,
        submitted: false,
        error: "",
    };
}

export function useOnlineBattleChoices({
    request,
    ownParty,
    battleState,
    onSubmitChoice,
}: UseOnlineBattleChoicesParams) {
    // The room session rejects repeated/outdated requests before updating React.
    const [state, setState] = useState(() => initialTurn(request));
    const turn = state.request === request ? state : initialTurn(request);
    const { choices, manualSwitchSlot, pendingTarget, submitted } = turn;
    const sending = useRef<SimulatorRequest | null>(null);
    const kind = getRequestKind(request);
    const isForceSwitch = kind === "switch";
    const partyRequests = useMemo(() => request.side?.pokemon ?? [], [request]);

    const selfActiveIndexes = battleState.playerActiveIndexes;
    const activePartyIndexByRequest = useMemo(
        () => mapRequestPartyIndexes(ownParty, partyRequests, selfActiveIndexes),
        [ownParty, partyRequests, selfActiveIndexes]
    );

    const switchSlots = availableSwitches(request, choices, index => activePartyIndexByRequest.get(index));

    const activePartyIndexes = useMemo(
        () =>
            resolveActivePartyIndexes({
                activePartyIndexByRequest,
                partyRequests,
                playerActiveIndexes: selfActiveIndexes,
            }),
        [activePartyIndexByRequest, partyRequests, selfActiveIndexes]
    );

    const currentSlot = choices.findIndex(choice => !choice);
    const isFinished = battleState.phase === "finished";
    const canChoose = !isFinished && !submitted && currentSlot >= 0;
    const activeMoves = canChoose ? request.active?.[currentSlot]?.moves ?? [] : [];
    const currentPokemonName = getCurrentActivePokemonName(partyRequests, currentSlot);
    const switchMenuVisible = canChoose && (manualSwitchSlot >= 0 || isForceSwitch);

    const submit = useCallback(async (value: string) => {
        if (sending.current === request || isFinished) return;
        sending.current = request;
        setState(previous => ({
            ...(previous.request === request ? previous : initialTurn(request)),
            submitted: true, error: "",
        }));
        try {
            await onSubmitChoice(value);
        } catch (error) {
            if (sending.current !== request) return;
            sending.current = null;
            setState(previous => previous.request !== request ? previous : {
                ...initialTurn(request),
                error: error instanceof Error ? error.message : "Não foi possível enviar a escolha.",
            });
        }
    }, [request, isFinished, onSubmitChoice]);

    const preview = kind === "teamPreview";
    const automatic = preview ? "team " + ownParty.map((_, i) => i + 1).join("") :
        hasCompleteChoices(choices) ? formatChoicesPayload(choices) : "";
    useEffect(() => {
        if (!automatic || submitted || turn.error || isFinished) return;
        // Defer auto-selection so an unmounted preview never submits.
        const timer = setTimeout(() => void submit(automatic), 0);
        return () => clearTimeout(timer);
    }, [automatic, submitted, turn.error, isFinished, submit]);

    function choose(command: string) {
        if (!canChoose) return;
        const next = [...choices];
        next[currentSlot] = command;
        setState({ ...turn, choices: next, pendingTarget: EMPTY_PENDING_TARGET, manualSwitchSlot: -1, error: "" });
        if (hasCompleteChoices(next)) void submit(formatChoicesPayload(next));
    }

    function handleMove(moveIndex: number) {
        const move = activeMoves[moveIndex];
        if (!canChoose || !move || move.disabled || switchMenuVisible || pendingTarget.slot >= 0) return;
        if (isLockedMoveRequest(activeMoves) || choices.length === 1) {
            choose("move " + (moveIndex + 1));
            return;
        }
        const targets = getTargets(
            move.target, currentSlot, partyRequests, activePartyIndexByRequest,
            battleState.enemyParty,
            battleState.enemyActiveIndexes
        );
        if (targets.length > 0) {
            setState({ ...turn, pendingTarget: { slot: currentSlot, moveIndex, targets } });
            return;
        }
        choose("move " + (moveIndex + 1));
    }

    function handleTarget(index: number) {
        const target = pendingTarget.targets[index];
        if (pendingTarget.slot !== currentSlot || !target) return;
        choose("move " + (pendingTarget.moveIndex + 1) + " " + target.choice);
    }

    function handleSwitch(partyIndex: number) {
        if (!switchMenuVisible) return;
        const slot = switchSlots.get(partyIndex);
        if (slot !== undefined) choose("switch " + slot);
    }

    function setManualSwitch(open: boolean) {
        if (!canChoose || isForceSwitch || pendingTarget.slot >= 0 || (open && !switchSlots.size)) return;
        setState({ ...turn, manualSwitchSlot: open ? currentSlot : -1 });
    }

    return {
        activeMoves, currentPokemonName, isForceSwitch, pendingTarget,
        choiceError: turn.error, submitted, isFinished, canChoose, switchMenuVisible,
        canCancelSwitch: manualSwitchSlot >= 0 && !isForceSwitch,
        activePartyIndexes, switchSlots, partyRequests, activePartyIndexByRequest,
        handleMove, handleTarget, handleSwitch, setManualSwitch,
        retryAutomatic: automatic && turn.error ? () => void submit(automatic) : undefined,
    };
}
