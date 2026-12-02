"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { BattleMove } from "@/game/battle/BattleRules";
import {
    MAX_PARTY_SIZE,
    type BattleCombatant,
    type PartySlotSummary,
} from "@/game/battle/BattleStats";
import type {
    BattleRenderState,
    BattleSide,
    BattleTargetOption,
    RenderedMoveEffect,
    RendererPhase,
} from "@/game/battle/BattleRenderer";
import { getArenaLayout } from "@/game/battle/BattleRenderer";
import type { HudState } from "@/components/game/battle-hud/types";
import type {
    SimulatorRequest,
    SimulatorRequestedMove,
} from "@/game/battle/pokemonShowdownSimulator";
import type { CanvasPokeballState } from "@/game/scenes/BattleScene";
import { OnlineBattleCanvas } from "./OnlineBattleCanvas";

interface OnlineBattleViewProps {
    battleState: HudState;
    request: SimulatorRequest | null;
    ownerParty: BattleCombatant[];
    guestParty: BattleCombatant[];
    playerName: string;
    opponentName: string;
    ruleset: { format: "singles" | "doubles" };
    onSubmitChoice: (choice: string) => Promise<void>;
    onLeave: () => void;
}

interface ChoiceTarget {
    choice: number;
    label: string;
    side: "player" | "enemy";
    partyIndex: number;
}

function normalizeMoveKey(value: string): string {
    return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function getNickname(ident: string): string {
    const separator = ident.indexOf(":");
    return separator >= 0 ? ident.slice(separator + 1).trim() : ident.trim();
}

function getRequestedMemberIndex(
    requested: NonNullable<NonNullable<SimulatorRequest["side"]>["pokemon"]>[number],
    party: BattleCombatant[],
    unusedIndexes: Set<number>,
    activeIndexes: number[]
): number | undefined {
    const nickname = getNickname(requested.ident).toLowerCase();
    const species = requested.details.split(",")[0].trim().toLowerCase();
    const matches = [...unusedIndexes].filter((index) => {
        const member = party[index];
        return (
            member.name.toLowerCase() === nickname ||
            (member.species ?? member.name).toLowerCase() === species
        );
    });
    const activeMatch = matches.find((index) => activeIndexes.includes(index));
    const benchMatch = matches.find((index) => !activeIndexes.includes(index));
    return requested.active
        ? activeMatch ?? matches[0]
        : benchMatch ?? matches[0];
}

function isRequestMemberAvailable(condition: string): boolean {
    const hpValue = Number.parseFloat(condition.split("/")[0]);
    return Number.isFinite(hpValue) && hpValue > 0 && !condition.includes("fnt");
}

function getTargets(
    moveTarget: string,
    actorSlot: number,
    ownSide: NonNullable<SimulatorRequest["side"]>["pokemon"],
    ownPartyIndexes: ReadonlyMap<number, number>,
    opponents: PartySlotSummary[],
    opponentActiveIndexes: number[]
): ChoiceTarget[] {
    const targets: ChoiceTarget[] = [];
    const targetFoes = ["normal", "any", "adjacentFoe"].includes(moveTarget);
    const targetAllies = ["any", "adjacentAlly", "adjacentAllyOrSelf"].includes(
        moveTarget
    );

    if (targetFoes) {
        const activeIndexes =
            opponentActiveIndexes.length > 0
                ? opponentActiveIndexes
                : opponents.filter((member) => member.isActive).map((member) => member.index);
        activeIndexes.forEach((partyIndex, position) => {
            const member = opponents.find((entry) => entry.index === partyIndex);
            if (!member || member.fainted) return;
            targets.push({
                choice: -(position + 1),
                label: member.name,
                side: "enemy",
                partyIndex,
            });
        });
    }

    if (targetAllies) {
        const sidePokemon = ownSide ?? [];
        sidePokemon.forEach((member, requestIndex) => {
            if (!member.active) return;
            const position =
                sidePokemon
                    .slice(0, requestIndex + 1)
                    .filter((entry) => entry.active).length - 1;
            const isActor = position === actorSlot;
            if (moveTarget === "adjacentAlly" && isActor) return;
            targets.push({
                choice: position + 1,
                label: `${getNickname(member.ident)}${isActor ? " (você)" : ""}`,
                side: "player",
                partyIndex: ownPartyIndexes.get(requestIndex) ?? position,
            });
        });
    }

    return targets;
}

function getRenderedCombatant(
    party: BattleCombatant[],
    partySummary: PartySlotSummary[],
    partyIndex: number
): BattleCombatant | undefined {
    const combatant = party[partyIndex];
    if (!combatant) return undefined;
    const summary = partySummary.find((member) => member.index === partyIndex);
    if (!summary) return combatant;
    return {
        ...combatant,
        currentHp: summary.currentHp,
        maxHp: summary.maxHp,
        status: summary.status,
    };
}

function getPokeballSlots(
    party: PartySlotSummary[],
    activeIndexes: number[]
): CanvasPokeballState[] {
    return Array.from({ length: MAX_PARTY_SIZE }, (_, index) => {
        const member = party.find((entry) => entry.index === index);
        if (!member) return "empty";
        if (member.fainted) return "fainted";
        return activeIndexes.includes(index) ? "active" : "available";
    });
}

function swapSideTimers(
    timers: Record<BattleSide, [number, number]>
): Record<BattleSide, [number, number]> {
    return { player: timers.enemy, enemy: timers.player };
}

function remapMoveEffect(effect: RenderedMoveEffect | null): RenderedMoveEffect | null {
    if (!effect) return null;

    const layout = getArenaLayout(800, 480);
    const hostPlayerPositions = [
        layout.playerPos,
        { x: 800 * 0.39, y: layout.playerPos.y - 20 },
    ];
    const hostEnemyPositions = [
        layout.enemyPos,
        { x: 800 * 0.62, y: layout.enemyPos.y + 42 },
    ];
    const positions = [
        ...hostPlayerPositions.map((from, index) => ({
            from,
            to: hostEnemyPositions[index]!,
        })),
        ...hostEnemyPositions.map((from, index) => ({
            from,
            to: hostPlayerPositions[index]!,
        })),
    ];
    const remapPoint = (point: { x: number; y: number }) => {
        const nearest = positions.reduce(
            (best, candidate) => {
                const distance =
                    (point.x - candidate.from.x) ** 2 +
                    (point.y - candidate.from.y) ** 2;
                return distance < best.distance ? { ...candidate, distance } : best;
            },
            { ...positions[0]!, distance: Number.POSITIVE_INFINITY }
        );
        return { ...nearest.to };
    };

    return {
        ...effect,
        from: remapPoint(effect.from),
        to: remapPoint(effect.to),
    };
}

function getHpBarColor(currentHp: number, maxHp: number): string {
    const safeMax = Math.max(1, maxHp);
    const ratio = Math.max(0, Math.min(1, currentHp / safeMax));
    if (ratio > 0.5) return "bg-emerald-500";
    if (ratio > 0.2) return "bg-amber-400";
    return "bg-rose-500";
}

function summaryFallbackAlive(
    partySummary: PartySlotSummary[],
    index: number,
    member: BattleCombatant | undefined
): boolean {
    const summary = partySummary.find((entry) => entry.index === index);
    if (summary) return !summary.fainted;
    return Boolean(member && member.currentHp > 0);
}

export function OnlineBattleView({
    battleState,
    request,
    ownerParty,
    guestParty,
    playerName,
    opponentName,
    ruleset,
    onSubmitChoice,
    onLeave,
}: OnlineBattleViewProps) {
    const ownParty = guestParty;
    const [choiceState, setChoiceState] = useState<{
        request: SimulatorRequest | null;
        choices: Array<string | null>;
    }>({ request: null, choices: [] });
    const choices =
        choiceState.request === request
            ? choiceState.choices
            : Array.from(
                  {
                      length: Math.max(
                          request?.active?.length ?? 0,
                          request?.forceSwitch?.length ?? 0
                      ),
                  },
                  (_, index) =>
                      request?.forceSwitch && !request.forceSwitch[index] ? "pass" : null
              );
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
    const [submittedForRequest, setSubmittedForRequest] =
        useState<SimulatorRequest | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const submittedRequest = useRef<SimulatorRequest | null>(null);

    useEffect(() => {
        if (!request) {
            setPendingTargetState({ request: null, value: null });
            setManualSwitchState({ request: null, slot: null });
        }
    }, [request]);

    const switchOnly = Boolean(request?.forceSwitch && !request.active?.length);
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
                battleState.enemyActiveIndexes
            );
            if (partyIndex === undefined) return;
            byRequest.set(requestIndex, partyIndex);
            unused.delete(partyIndex);
        });
        return byRequest;
    }, [ownParty, partyRequests, battleState.enemyActiveIndexes]);
    const usedSwitchIndexes = useMemo(
        () =>
            choices
                .filter((choice): choice is string => choice?.startsWith("switch ") ?? false)
                .map((choice) => Number.parseInt(choice.slice("switch ".length), 10) - 1),
        [choices]
    );
    const activePartyIndexes = new Set(
        [...activePartyIndexByRequest.entries()]
            .filter(([requestIndex]) => partyRequests[requestIndex]?.active)
            .map(([, partyIndex]) => partyIndex)
    );
    const availableSwitchIndexes = ownParty.flatMap((member, index) => {
        const requestEntry = [...activePartyIndexByRequest.entries()].find(
            ([, partyIndex]) => partyIndex === index
        );
        const requestedMember = requestEntry
            ? partyRequests[requestEntry[0]]
            : undefined;
        const isAlive = requestedMember
            ? isRequestMemberAvailable(requestedMember.condition)
            : summaryFallbackAlive(battleState.enemyParty, index, member);
        return isAlive &&
            !activePartyIndexes.has(index) &&
            !usedSwitchIndexes.includes(index)
            ? [index]
            : [];
    });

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
    const currentRequestedMember = partyRequests.filter((member) => member.active)[
        currentSlot
    ];
    const currentPokemonName = currentRequestedMember
        ? getNickname(currentRequestedMember.ident)
        : "Pokémon";

    async function submitChoiceValue(value: string) {
        if (!request || submittedRequest.current === request) return;
        submittedRequest.current = request;
        setSubmittedForRequest(request);
        setChoiceErrorState({ request, error: null });
        setSubmitting(true);
        try {
            await onSubmitChoice(value);
        } catch (error) {
            submittedRequest.current = null;
            setSubmittedForRequest(null);
            setChoiceErrorState({
                request,
                error:
                    error instanceof Error
                        ? error.message
                        : "Não foi possível enviar sua escolha.",
            });
        } finally {
            setSubmitting(false);
        }
    }

    async function submitIfComplete(nextChoices: Array<string | null>) {
        if (nextChoices.length === 0 || nextChoices.some((choice) => choice === null)) {
            return;
        }
        await submitChoiceValue(nextChoices.join(", "));
    }

    const teamPreview = Boolean(request?.teamPreview);

    useEffect(() => {
        if (!request || !teamPreview) return;
        if (
            submittedRequest.current === request ||
            submittedForRequest === request ||
            submitting
        ) {
            return;
        }
        const defaultTeamChoice = choices.length
            ? choices
            : [`team ${ownParty.map((_, index) => index + 1).join("")}`];
        if (defaultTeamChoice.some((choice) => choice === null)) return;
        void submitChoiceValue(defaultTeamChoice.join(", "));
    }, [request, teamPreview, choices, ownParty, submittedForRequest, submitting]);

    function setChoice(slot: number, value: string) {
        const next = [...choices];
        next[slot] = value;
        setChoiceState({ request, choices: next });
        void submitIfComplete(next);
    }

    function handleMove(move: SimulatorRequestedMove, moveIndex: number) {
        if (!canChoose) return;
        const isSpreadOrSelfTarget = [
            "self",
            "allAdjacent",
            "allAdjacentFoes",
            "allySide",
            "foeSide",
            "all",
        ].includes(move.target);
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
        if (!canChoose || currentSlot < 0 || usedSwitchIndexes.includes(partyIndex)) {
            return;
        }
        if (activePartyIndexes.has(partyIndex)) return;
        const member = ownParty[partyIndex];
        const requestEntry = [...activePartyIndexByRequest.entries()].find(
            ([, index]) => index === partyIndex
        );
        const requestedMember = requestEntry
            ? partyRequests[requestEntry[0]]
            : undefined;
        const isAlive = requestedMember
            ? isRequestMemberAvailable(requestedMember.condition)
            : summaryFallbackAlive(battleState.enemyParty, partyIndex, member);
        if (!member || !isAlive) return;
        setChoice(currentSlot, `switch ${partyIndex + 1}`);
        setManualSwitchSlot(null);
    }

    const allChoicesSubmitted =
        choices.length > 0 && choices.every((choice) => choice !== null) && !submitting;
    const isFinished = battleState.phase === "finished";
    const hasPendingRequestChoice =
        Boolean(request) &&
        slotCount > 0 &&
        !allChoicesSubmitted &&
        submittedForRequest !== request &&
        submittedRequest.current !== request;
    const canChoose = !isFinished && hasPendingRequestChoice;
    const switchMenuVisible =
        !teamPreview &&
        !isFinished &&
        hasPendingRequestChoice &&
        (manualSwitchSlot !== null || switchOnly);
    const canPassSwitch =
        switchOnly && availableSwitchIndexes.length === 0 && currentSlot >= 0;
    const canCancelSwitch = manualSwitchSlot !== null && !switchOnly;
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

    const canvasMoves: BattleMove[] = activeMoves.map((move, index) => {
        const requestedKey = normalizeMoveKey(move.id || move.move);
        const partyMoves =
            activePartyIndex === undefined
                ? undefined
                : ownParty[activePartyIndex]?.moves;
        const baseMove =
            partyMoves?.find(
                (entry) =>
                    normalizeMoveKey(entry.id) === requestedKey ||
                    normalizeMoveKey(entry.name) === requestedKey
            ) ?? partyMoves?.[index];
        if (!baseMove) {
            return {
                id: move.id,
                name: move.move,
                type: "normal",
                category: "physical",
                power: 0,
                accuracy: 100,
                description: "Golpe não encontrado no time recebido.",
                disabled: true,
            };
        }
        return {
            ...baseMove,
            name: move.move,
            disabled: move.disabled || move.pp <= 0,
        };
    });

    const moveTargets: BattleTargetOption[] = (pendingTarget?.targets ?? []).map(
        (target) => ({
            choice: String(target.choice),
            name: target.label,
            side: target.side,
            partyIndex: target.partyIndex,
        })
    );

    const guestShake = useMemo(
        () => swapSideTimers(battleState.shake),
        [battleState.shake]
    );
    const guestAttackTimer = useMemo(
        () => swapSideTimers(battleState.attackTimer),
        [battleState.attackTimer]
    );
    const guestMoveEffect = useMemo(
        () => remapMoveEffect(battleState.activeMoveEffect),
        [battleState.activeMoveEffect]
    );

    const activePlayerIndexes = battleState.enemyActiveIndexes;
    const activeEnemyIndexes = battleState.playerActiveIndexes;
    const activePlayerIndex = activePlayerIndexes[0] ?? 0;
    const activeEnemyIndex = activeEnemyIndexes[0] ?? 0;
    const activePlayerSecondIndex = activePlayerIndexes[1];
    const activeEnemySecondIndex = activeEnemyIndexes[1];

    const pendingMove = pendingTarget
        ? activeMoves[pendingTarget.moveIndex]
        : undefined;

    const renderPhase: RendererPhase = isFinished
        ? "finished"
        : teamPreview
          ? "executing"
          : pendingTarget && canChoose
            ? "targeting"
            : switchMenuVisible
              ? "switching"
              : canChoose
                ? "choosing"
                : "executing";

    const enemyPrimary = getRenderedCombatant(
        ownerParty,
        battleState.playerParty,
        activeEnemyIndex
    );
    const enemySecondary =
        activeEnemySecondIndex === undefined
            ? undefined
            : getRenderedCombatant(
                  ownerParty,
                  battleState.playerParty,
                  activeEnemySecondIndex
              );

    const renderState: BattleRenderState = {
        width: 800,
        height: 480,
        phase: renderPhase,
        statusMessage: teamPreview
            ? "Confirme sua equipe para iniciar."
            : battleState.message || "Aguardando a próxima ação...",
        selectedMoveName: pendingMove?.move ?? "",
        activePlayerIndex,
        activeEnemyIndex,
        player: getRenderedCombatant(
            guestParty,
            battleState.enemyParty,
            activePlayerIndex
        ),
        enemy: enemyPrimary,
        playerSecond:
            activePlayerSecondIndex === undefined
                ? undefined
                : getRenderedCombatant(
                      guestParty,
                      battleState.enemyParty,
                      activePlayerSecondIndex
                  ),
        enemySecond: enemySecondary,
        activePlayerSecondIndex,
        activeEnemySecondIndex,
        isDoubles: ruleset.format === "doubles",
        targetOptions: moveTargets,
        moves: renderPhase === "choosing" ? canvasMoves : [],
        selectedMoveIndex: 0,
        canvasControlsVisible: !teamPreview && !switchMenuVisible,
        moveTargetTypes: enemyPrimary?.types,
        moveTargetTypesSecond: enemySecondary?.types,
        playerPokeballs: getPokeballSlots(
            battleState.enemyParty,
            activePlayerIndexes
        ),
        enemyPokeballs: getPokeballSlots(
            battleState.playerParty,
            activeEnemyIndexes
        ),
        shake: guestShake,
        attackTimer: guestAttackTimer,
        activeMoveEffect: guestMoveEffect,
        introTimer: battleState.introTimer,
        victoryElapsed: battleState.victoryElapsed,
        winnerSide:
            battleState.winnerSide === "player"
                ? "enemy"
                : battleState.winnerSide === "enemy"
                  ? "player"
                  : null,
    };

    const switchOptions = ownParty.map((member, partyIndex) => {
        const requestEntry = [...activePartyIndexByRequest.entries()].find(
            ([, index]) => index === partyIndex
        );
        const requestedMember = requestEntry
            ? partyRequests[requestEntry[0]]
            : undefined;
        const summary = battleState.enemyParty.find(
            (partyMember) => partyMember.index === partyIndex
        );
        const fainted = requestedMember
            ? !isRequestMemberAvailable(requestedMember.condition)
            : summary
              ? summary.fainted
              : member.currentHp <= 0;

        return {
            partyIndex,
            name: member.name,
            spriteUrl: member.spriteUrl,
            status: summary?.status ?? member.status,
            isActive: activePartyIndexes.has(partyIndex),
            fainted,
            currentHp: Math.max(0, summary?.currentHp ?? member.currentHp),
            maxHp: Math.max(1, summary?.maxHp ?? member.maxHp),
            disabled:
                fainted ||
                activePartyIndexes.has(partyIndex) ||
                usedSwitchIndexes.includes(partyIndex) ||
                submitting,
        };
    });

    const switchSubtitle = switchOnly
        ? `Escolha a reserva para o espaço ${currentSlot + 1}.`
        : `Escolha quem entrará no lugar de ${currentPokemonName}.`;

    return (
        <div className="w-full space-y-3 px-4 text-slate-100 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-violet-300">
                        Batalha online
                    </p>
                    <h2 className="text-lg font-black text-white">
                        {battleState.turnPhase === "final"
                            ? "Fase final"
                            : `Turno ${battleState.turnPhase}`}
                    </h2>
                </div>
                <button
                    type="button"
                    onClick={onLeave}
                    className="rounded-lg border border-red-500/30 px-3 py-2 text-xs font-bold text-red-200 hover:bg-red-950/40"
                >
                    Sair da sala
                </button>
            </div>

            <OnlineBattleCanvas
                renderState={renderState}
                ownerParty={ownerParty}
                guestParty={guestParty}
                playerName={playerName}
                opponentName={opponentName}
                teamPreview={teamPreview}
                teamPreviewPending={submitting || submittedForRequest === request}
                switchMenuVisible={switchMenuVisible}
                onMoveSelected={(index) => {
                    const move = activeMoves[index];
                    if (move) handleMove(move, index);
                }}
                onTargetSelected={(index) => {
                    const target = pendingTarget?.targets[index];
                    if (!pendingTarget || !target) return;
                    setChoice(
                        pendingTarget.slot,
                        `move ${pendingTarget.moveIndex + 1} ${target.choice}`
                    );
                    setPendingTarget(null);
                }}
                onSwitchRequested={() => {
                    if (canChoose) setManualSwitchSlot(currentSlot);
                }}
            />

            {switchMenuVisible && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Trocar Pokémon"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
                >
                    <div className="w-full max-w-2xl rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <h3 className="text-base font-bold text-white">
                                    Trocar Pokémon
                                </h3>
                                <p className="mt-0.5 text-xs text-slate-300">
                                    {switchSubtitle}
                                </p>
                            </div>
                            {canCancelSwitch && (
                                <button
                                    type="button"
                                    onClick={() => setManualSwitchSlot(null)}
                                    className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                                >
                                    Voltar
                                </button>
                            )}
                        </div>

                        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {switchOptions.map((option) => {
                                const hpRatio = Math.max(
                                    0,
                                    Math.min(100, (option.currentHp / option.maxHp) * 100)
                                );
                                return (
                                    <button
                                        key={option.partyIndex}
                                        type="button"
                                        disabled={option.disabled}
                                        onClick={() => handleSwitch(option.partyIndex)}
                                        className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
                                            option.isActive
                                                ? "border-sky-400/70 bg-sky-950/35"
                                                : option.disabled
                                                  ? "cursor-not-allowed border-slate-800 bg-slate-900/60 opacity-55"
                                                  : "border-slate-700 bg-slate-800/80 hover:border-sky-400 hover:bg-slate-800"
                                        }`}
                                    >
                                        {option.spriteUrl ? (
                                            <img
                                                src={option.spriteUrl}
                                                alt={option.name}
                                                className="h-12 w-12 shrink-0 object-contain"
                                            />
                                        ) : (
                                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-950 text-xs font-bold text-slate-400">
                                                #{option.partyIndex + 1}
                                            </div>
                                        )}

                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="truncate text-sm font-bold text-white">
                                                    {option.name}
                                                </span>
                                                {option.isActive ? (
                                                    <span className="shrink-0 rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-sky-300">
                                                        Em campo
                                                    </span>
                                                ) : option.fainted ? (
                                                    <span className="shrink-0 rounded bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-300">
                                                        Desmaiado
                                                    </span>
                                                ) : option.status ? (
                                                    <span className="shrink-0 rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-200">
                                                        {option.status}
                                                    </span>
                                                ) : null}
                                            </div>

                                            <div className="mt-1.5 flex items-center justify-between text-xs text-slate-300">
                                                <span>HP</span>
                                                <span>
                                                    {option.currentHp}/{option.maxHp}
                                                </span>
                                            </div>

                                            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-950">
                                                <div
                                                    className={`h-full transition-all ${getHpBarColor(
                                                        option.currentHp,
                                                        option.maxHp
                                                    )}`}
                                                    style={{ width: `${hpRatio}%` }}
                                                />
                                            </div>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>

                        {canPassSwitch && (
                            <div className="mt-4 flex justify-end">
                                <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={() => setChoice(currentSlot, "pass")}
                                    className="rounded-lg border border-amber-400/60 bg-amber-950/60 px-4 py-2 text-xs font-bold text-amber-100 hover:bg-amber-900/60 disabled:opacity-50"
                                >
                                    Sem reservas — passar
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {choiceError && (
                <p
                    role="alert"
                    className="rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-sm text-red-200"
                >
                    {choiceError}
                </p>
            )}
        </div>
    );
}