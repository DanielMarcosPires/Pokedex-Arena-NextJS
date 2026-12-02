"use client";

import { useMemo, type RefObject } from "react";
import type { BattleCombatant, PartySlotSummary } from "@/game/battle/BattleStats";
import type { HudState } from "@/components/game/battle-hud/types";
import type {
    BattleRuleset,
    SimulatorRequest,
} from "@/game/battle/pokemonShowdownSimulator";
import type {
    BattleRenderState,
    BattleSwitchOption,
} from "@/game/battle/BattleRenderer";
import { BattleStageView } from "@/components/game/online/OnlineBattleCanvas";
import { useOnlineBattleChoices } from "./useOnlineBattleChoices";
import {
    isRequestMemberAvailable,
    summaryFallbackAlive,
    type ChoiceTarget,
} from "./onlineBattleRenderAdapter";

interface OnlineBattleViewProps {
    role?: "host" | "guest";
    battleState: HudState;
    request: SimulatorRequest | null;
    ownerParty?: BattleCombatant[];
    guestParty?: BattleCombatant[];
    ownParty?: BattleCombatant[];
    ownPartySummary?: PartySlotSummary[];
    ruleset?: BattleRuleset;
    playerName?: string;
    opponentName?: string;
    canvasContainerRef?: RefObject<HTMLDivElement | null>;
    onSubmitChoice: (choice: string) => Promise<void>;
    onLeave?: () => void;
    onLeaveBattle?: () => void;
    onReturnToRoom?: () => void;
    onRematch?: () => void;
}

export function OnlineBattleView({
    role,
    battleState,
    request,
    ownerParty,
    guestParty,
    ownParty,
    ownPartySummary,
    playerName,
    opponentName,
    onSubmitChoice,
    onLeave,
    onLeaveBattle,
    onReturnToRoom,
    onRematch,
}: OnlineBattleViewProps) {
    const resolvedRole: "host" | "guest" = useMemo(() => {
        if (role) return role;
        if (
            Array.isArray(guestParty) &&
            guestParty.length > 0 &&
            (!Array.isArray(ownerParty) || ownerParty.length === 0)
        ) {
            return "guest";
        }
        return "host";
    }, [role, ownerParty, guestParty]);

    const resolvedOwnParty: BattleCombatant[] = useMemo(() => {
        if (Array.isArray(ownParty)) return ownParty;
        if (resolvedRole === "guest") {
            return Array.isArray(guestParty) ? guestParty : [];
        }
        return Array.isArray(ownerParty) ? ownerParty : [];
    }, [ownParty, guestParty, ownerParty, resolvedRole]);

    const resolvedEnemyParty: BattleCombatant[] = useMemo(() => {
        if (resolvedRole === "guest") {
            return Array.isArray(ownerParty) ? ownerParty : [];
        }
        return Array.isArray(guestParty) ? guestParty : [];
    }, [resolvedRole, ownerParty, guestParty]);

    const handleLeaveAction = onLeave ?? onLeaveBattle ?? (() => {});

    const {
        currentSlot,
        activeMoves,
        currentPokemonName,
        pendingTarget,
        setPendingTarget,
        setManualSwitchSlot,
        choiceError,
        submittedForRequest,
        submitting,
        isFinished,
        canChoose,
        switchMenuVisible,
        canCancelSwitch,
        activePartyIndexes,
        usedSwitchIndexes,
        partyRequests,
        activePartyIndexByRequest,
        setChoice,
        handleMove,
        handleSwitch,
    } = useOnlineBattleChoices({
        request,
        ownParty: resolvedOwnParty,
        battleState,
        onSubmitChoice,
    });

    const hasSubmittedCurrent =
        Boolean(request) && (submitting || submittedForRequest === request);
    const hostStillChoosingFirst =
        !request &&
        (battleState.phase === "choosing" || battleState.phase === "switching");

    const effectiveCanChoose =
        Boolean(request) &&
        !isFinished &&
        !hasSubmittedCurrent &&
        canChoose;

    const activePlayerIndex = battleState.playerActiveIndexes[0] ?? 0;
    const activeEnemyIndex = battleState.enemyActiveIndexes[0] ?? 0;

    const activePlayerCombatant = useMemo(() => {
        const base =
            resolvedOwnParty[activePlayerIndex] ?? resolvedOwnParty[0];
        if (!base) return undefined;
        return {
            ...base,
            hp:
                typeof battleState.playerHp === "number"
                    ? battleState.playerHp
                    : base.hp,
            maxHp:
                typeof battleState.playerMaxHp === "number"
                    ? battleState.playerMaxHp
                    : base.maxHp,
        };
    }, [
        resolvedOwnParty,
        activePlayerIndex,
        battleState.playerHp,
        battleState.playerMaxHp,
    ]);

    const activeEnemyCombatant = useMemo(() => {
        const base =
            resolvedEnemyParty[activeEnemyIndex] ?? resolvedEnemyParty[0];
        if (!base) return undefined;
        return {
            ...base,
            hp:
                typeof battleState.enemyHp === "number"
                    ? battleState.enemyHp
                    : base.hp,
            maxHp:
                typeof battleState.enemyMaxHp === "number"
                    ? battleState.enemyMaxHp
                    : base.maxHp,
        };
    }, [
        resolvedEnemyParty,
        activeEnemyIndex,
        battleState.enemyHp,
        battleState.enemyMaxHp,
    ]);

    const isActiveFainted =
        effectiveCanChoose && (activePlayerCombatant?.hp ?? 0) <= 0;
    const isSwitching =
        effectiveCanChoose && (switchMenuVisible || isActiveFainted);
    const canCancelCanvasSwitch =
        isSwitching && canCancelSwitch && !isActiveFainted;

    const switchOptions: BattleSwitchOption[] = useMemo(() => {
        if (!isSwitching) return [];
        return resolvedOwnParty.map((member, partyIndex) => {
            const requestEntry = [...activePartyIndexByRequest.entries()].find(
                ([, mappedIndex]) => mappedIndex === partyIndex
            );
            const requestedMember = requestEntry
                ? partyRequests[requestEntry[0]]
                : undefined;

            const isActive =
                activePartyIndexes.has(partyIndex) ||
                Boolean(requestedMember?.active);
            const isAlive = requestedMember
                ? isRequestMemberAvailable(requestedMember.condition)
                : summaryFallbackAlive(
                      battleState.playerParty,
                      partyIndex,
                      member
                  );
            const used = usedSwitchIndexes.includes(partyIndex);

            return {
                partyIndex,
                name: member.name,
                hp: member.hp,
                maxHp: member.maxHp,
                fainted: !isAlive,
                active: isActive,
                disabled: isActive || !isAlive || used || submitting || hasSubmittedCurrent,
            };
        });
    }, [
        isSwitching,
        resolvedOwnParty,
        activePartyIndexByRequest,
        partyRequests,
        activePartyIndexes,
        battleState.playerParty,
        usedSwitchIndexes,
        submitting,
        hasSubmittedCurrent,
    ]);

    const renderPhase =
        isFinished || battleState.phase === "finished"
            ? "finished"
            : isSwitching
                ? "switching"
                : hostStillChoosingFirst
                    ? "waiting"
                    : effectiveCanChoose
                        ? pendingTarget
                            ? "targeting"
                            : "choosing"
                        : battleState.phase === "choosing" && hasSubmittedCurrent
                            ? "waiting"
                            : battleState.phase;

    const statusBannerMessage = isFinished
        ? battleState.message
        : isSwitching
            ? choiceError ||
              (isActiveFainted
                  ? `O Pokémon ativo desmaiou. Escolhe quem entra no lugar de ${currentPokemonName}.`
                  : `Escolhe quem entra no lugar de ${currentPokemonName}.`)
            : hostStillChoosingFirst
                ? "A aguardar o anfitrião iniciar o turno..."
                : choiceError
                    ? choiceError
                    : submitting || hasSubmittedCurrent
                        ? "A aguardar a escolha do adversário..."
                        : effectiveCanChoose
                            ? pendingTarget
                                ? `Escolhe o alvo para ${
                                      activeMoves[pendingTarget.moveIndex]?.move ?? "o golpe"
                                  }.`
                                : `O que ${currentPokemonName} vai fazer?`
                            : battleState.message;

    const turnPhaseLabel =
        renderPhase === "finished"
            ? "Batalha concluída"
            : battleState.turnPhase === "final"
                ? "Turno final"
                : battleState.turnPhase === "resolution"
                    ? "Turno resolution"
                    : "Turno initial";

    function handleSelectTargetByIndex(targetIndex: number) {
        const target: ChoiceTarget | undefined = pendingTarget?.targets[targetIndex];
        if (!pendingTarget || !target || currentSlot < 0) return;
        const moveNum = pendingTarget.moveIndex + 1;
        const choice =
            target.choice !== undefined
                ? `move ${moveNum} ${target.choice}`
                : `move ${moveNum}`;
        setPendingTarget(null);
        setChoice(currentSlot, choice);
    }

    function handleSelectMoveByIndex(moveIndex: number) {
        const move = activeMoves[moveIndex];
        if (!move) return;
        handleMove(move, moveIndex);
    }

    const stageRenderState = useMemo(() => {
        const stagePhase: BattleRenderState["phase"] =
            renderPhase === "targeting"
                ? "targeting"
                : renderPhase === "switching"
                    ? "switching"
                    : renderPhase === "finished"
                        ? "finished"
                        : renderPhase === "choosing"
                            ? "choosing"
                            : "executing";

        return {
            ...battleState,
            width: 800,
            height: 480,
            phase: stagePhase,
            player: activePlayerCombatant,
            enemy: activeEnemyCombatant,
            activePlayerIndex,
            activeEnemyIndex,
            switchOptions,
            canCancelSwitch: canCancelCanvasSwitch,
            message: statusBannerMessage,
        } as unknown as BattleRenderState;
    }, [
        battleState,
        renderPhase,
        activePlayerCombatant,
        activeEnemyCombatant,
        activePlayerIndex,
        activeEnemyIndex,
        switchOptions,
        canCancelCanvasSwitch,
        statusBannerMessage,
    ]);

    const showRematchButton =
        renderPhase === "finished" &&
        resolvedRole === "host" &&
        typeof onRematch === "function";
    const showReturnToRoomButton =
        typeof onReturnToRoom === "function" &&
        (resolvedRole === "host" || renderPhase === "finished");

    const ownDisplayName =
        playerName ??
        (resolvedRole === "host" ? "Anfitrião" : "Convidado");
    const enemyDisplayName =
        opponentName ??
        (resolvedRole === "host" ? "Convidado" : "Anfitrião");

    return (
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-3 py-3 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700/80 bg-slate-900/90 px-4 py-2.5 text-xs text-slate-200">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 font-semibold text-emerald-300">
                        BATALHA ONLINE
                    </span>
                    <span className="font-semibold text-white">{turnPhaseLabel}</span>
                    <span className="text-slate-400">•</span>
                    <span>
                        {ownDisplayName} ({resolvedRole === "host" ? "Anfitrião" : "Convidado"})
                    </span>
                    <span className="text-slate-400">•</span>
                    <span className="text-slate-300">vs {enemyDisplayName}</span>
                </div>

                <div className="flex items-center gap-2">
                    {showReturnToRoomButton && (
                        <button
                            type="button"
                            onClick={onReturnToRoom}
                            className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-700"
                        >
                            Voltar à sala
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={handleLeaveAction}
                        className="rounded-lg border border-rose-500/40 bg-rose-950/60 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-900/70"
                    >
                        Sair da sala
                    </button>
                </div>
            </div>

            <div className="relative">
                <BattleStageView
                    perspective={resolvedRole === "guest" ? "guest" : "owner"}
                    renderState={stageRenderState}
                    participants={{
                        ownParty: resolvedOwnParty,
                        enemyParty: resolvedEnemyParty,
                        ownName: ownDisplayName,
                        enemyName: enemyDisplayName,
                    }}
                    controls={{
                        locked: !effectiveCanChoose,
                        onSelectMove: handleSelectMoveByIndex,
                        onSelectTarget: handleSelectTargetByIndex,
                        onRequestSwitch: () => setManualSwitchSlot(currentSlot),
                        onSelectSwitch: handleSwitch,
                        onCancelSwitch: () => setManualSwitchSlot(null),
                    }}
                />

                {renderPhase === "finished" && (
                    <div className="absolute inset-0 z-20 flex items-center justify-center rounded bg-slate-950/75 p-4 backdrop-blur-sm">
                        <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 text-center shadow-2xl">
                            <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                                Fim da batalha
                            </p>
                            <h2 className="mt-1 text-xl font-bold text-white">
                                {statusBannerMessage}
                            </h2>
                            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                                {showRematchButton && (
                                    <button
                                        type="button"
                                        onClick={onRematch}
                                        className="rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
                                    >
                                        Jogar novamente
                                    </button>
                                )}
                                {showReturnToRoomButton && (
                                    <button
                                        type="button"
                                        onClick={onReturnToRoom}
                                        className="rounded-xl border border-slate-600 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700"
                                    >
                                        Voltar à sala
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={handleLeaveAction}
                                    className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-slate-800"
                                >
                                    Sair da sala
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}