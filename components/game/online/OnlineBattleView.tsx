"use client";

import { useMemo, useRef, useState } from "react";
import type { BattleMove } from "@/game/battle/BattleRules";
import {
    MAX_PARTY_SIZE,
    type BattleCombatant,
    type PartySlotSummary,
} from "@/game/battle/BattleStats";
import type {
    BattleRenderState,
    BattleTargetOption,
    RendererPhase,
} from "@/game/battle/BattleRenderer";
import type { HudState } from "@/components/game/battle-hud/types";
import type { SimulatorRequest, SimulatorRequestedMove } from "@/game/battle/pokemonShowdownSimulator";
import type { CanvasPokeballState } from "@/game/scenes/BattleScene";
import { OnlineBattleCanvas } from "./OnlineBattleCanvas";

interface OnlineBattleViewProps {
    battleState: HudState;
    request: SimulatorRequest | null;
    ownerParty: BattleCombatant[];
    guestParty: BattleCombatant[];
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
        sidePokemon
            .forEach((member, requestIndex) => {
                if (!member.active) return;
                const position = sidePokemon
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

export function OnlineBattleView({
    battleState,
    request,
    ownerParty,
    guestParty,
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
    const switchOnly = Boolean(request?.forceSwitch && !request.active?.length);
    const slotCount = Math.max(request?.active?.length ?? 0, request?.forceSwitch?.length ?? 0);
    const partyRequests = useMemo(
        () => request?.side?.pokemon ?? [],
        [request]
    );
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
        const summary = battleState.enemyParty.find(
            (partyMember) => partyMember.index === index
        );
        const isAlive = requestedMember
            ? isRequestMemberAvailable(requestedMember.condition)
            : summary
              ? !summary.fainted
              : member.currentHp > 0;
        return isAlive &&
            !activePartyIndexes.has(index) &&
            !usedSwitchIndexes.includes(index)
            ? [index]
            : [];
    });

    function setPendingTarget(value: {
        slot: number;
        moveIndex: number;
        targets: ChoiceTarget[];
    } | null): void {
        setPendingTargetState({ request, value });
    }

    function setManualSwitchSlot(slot: number | null): void {
        setManualSwitchState({ request, slot });
    }

    const currentSlot = choices.findIndex((choice) => choice === null);
    const activeMoves = request?.active?.[currentSlot]?.moves ?? [];
    const currentRequestedMember = partyRequests.filter((member) => member.active)[currentSlot];
    const currentPokemonName = currentRequestedMember
        ? getNickname(currentRequestedMember.ident)
        : "Pokémon";

    async function submitIfComplete(nextChoices: Array<string | null>) {
        if (nextChoices.length === 0 || nextChoices.some((choice) => choice === null)) return;
        if (!request || submittedRequest.current === request) return;
        submittedRequest.current = request;
        setSubmittedForRequest(request);
        setChoiceErrorState({ request, error: null });
        setSubmitting(true);
        try {
            await onSubmitChoice(nextChoices.join(", "));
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

    function setChoice(slot: number, value: string) {
        const next = [...choices];
        next[slot] = value;
        setChoiceState({ request, choices: next });
        void submitIfComplete(next);
    }

    function handleMove(move: SimulatorRequestedMove, moveIndex: number) {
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
        if (currentSlot < 0 || usedSwitchIndexes.includes(partyIndex)) return;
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
            : Boolean(member && member.currentHp > 0);
        if (!member || !isAlive) return;
        setChoice(currentSlot, `switch ${partyIndex + 1}`);
        setManualSwitchSlot(null);
    }

    const allChoicesSubmitted =
        choices.length > 0 && choices.every((choice) => choice !== null) && !submitting;
    const teamPreview = Boolean(request?.teamPreview);
    const canChoose =
        Boolean(request) &&
        slotCount > 0 &&
        !allChoicesSubmitted &&
        submittedForRequest !== request;
    const switchMenuVisible =
        !teamPreview && canChoose && (manualSwitchSlot !== null || switchOnly);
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
        const baseMove =
            activePartyIndex === undefined
                ? undefined
                : ownParty[activePartyIndex]?.moves.find(
                      (entry) =>
                          entry.id.toLowerCase() === move.id.toLowerCase()
                  ) ?? ownParty[activePartyIndex]?.moves[index];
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
    const activePlayerIndexes = battleState.enemyActiveIndexes;
    const activeEnemyIndexes = battleState.playerActiveIndexes;
    const activePlayerIndex = activePlayerIndexes[0] ?? 0;
    const activeEnemyIndex = activeEnemyIndexes[0] ?? 0;
    const activePlayerSecondIndex = activePlayerIndexes[1];
    const activeEnemySecondIndex = activeEnemyIndexes[1];
    const pendingMove = pendingTarget
        ? activeMoves[pendingTarget.moveIndex]
        : undefined;
    const renderPhase: RendererPhase = teamPreview
        ? "executing"
        : pendingTarget && canChoose
          ? "targeting"
          : switchMenuVisible
            ? "switching"
            : canChoose
              ? "choosing"
              : battleState.phase === "finished"
                ? "finished"
                : "executing";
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
        enemy: getRenderedCombatant(
            ownerParty,
            battleState.playerParty,
            activeEnemyIndex
        ),
        playerSecond:
            activePlayerSecondIndex === undefined
                ? undefined
                : getRenderedCombatant(
                      guestParty,
                      battleState.enemyParty,
                      activePlayerSecondIndex
                  ),
        enemySecond:
            activeEnemySecondIndex === undefined
                ? undefined
                : getRenderedCombatant(
                      ownerParty,
                      battleState.playerParty,
                      activeEnemySecondIndex
                  ),
        activePlayerSecondIndex,
        activeEnemySecondIndex,
        isDoubles: ruleset.format === "doubles",
        targetOptions: moveTargets,
        moves: renderPhase === "choosing" ? canvasMoves : [],
        selectedMoveIndex: 0,
        canvasControlsVisible: !teamPreview && !switchMenuVisible,
        moveTargetTypes: getRenderedCombatant(
            ownerParty,
            battleState.playerParty,
            activeEnemyIndex
        )?.types,
        moveTargetTypesSecond:
            activeEnemySecondIndex === undefined
                ? undefined
                : getRenderedCombatant(
                      ownerParty,
                      battleState.playerParty,
                      activeEnemySecondIndex
                  )?.types,
        playerPokeballs: getPokeballSlots(
            battleState.enemyParty,
            activePlayerIndexes
        ),
        enemyPokeballs: getPokeballSlots(
            battleState.playerParty,
            activeEnemyIndexes
        ),
        shake: { player: [0, 0], enemy: [0, 0] },
        attackTimer: { player: [0, 0], enemy: [0, 0] },
        activeMoveEffect: null,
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
            currentHp: summary?.currentHp ?? member.currentHp,
            maxHp: summary?.maxHp ?? member.maxHp,
            disabled:
                fainted ||
                activePartyIndexes.has(partyIndex) ||
                usedSwitchIndexes.includes(partyIndex) ||
                submitting,
        };
    });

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
                teamPreview={teamPreview}
                teamPreviewPending={submitting || submittedForRequest === request}
                switchMenuVisible={switchMenuVisible}
                switchTitle={
                    switchOnly
                        ? `Escolha a reserva para o espaço ${currentSlot + 1}`
                        : `Escolha quem entrará no lugar de ${currentPokemonName}`
                }
                switchOptions={switchOptions}
                canPassSwitch={
                    switchOnly && availableSwitchIndexes.length === 0 && currentSlot >= 0
                }
                canCancelSwitch={manualSwitchSlot !== null && !switchOnly}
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
                onSwitchRequested={() => setManualSwitchSlot(currentSlot)}
                onSwitchSelected={handleSwitch}
                onPassSwitch={() => setChoice(currentSlot, "pass")}
                onSwitchMenuClosed={() => setManualSwitchSlot(null)}
                onTeamPreviewConfirmed={() =>
                    void submitIfComplete(
                        choices.length
                            ? choices
                            : [`team ${ownParty.map((_, index) => index + 1).join("")}`]
                    )
                }
            />

            {choiceError && (
                <p role="alert" className="rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-sm text-red-200">
                    {choiceError}
                </p>
            )}
        </div>
    );
}
