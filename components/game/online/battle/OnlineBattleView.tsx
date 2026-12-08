"use client";

import { useEffect, useMemo, type RefObject } from "react";
import { BattleMusicController } from "@/game/battle/BattleMusic";
import { ONLINE_BATTLE_MUSIC } from "@/game/battle/audio/onlineBattleMusic";
import { remapMoveEffect, swapSideTimers } from "./adapters/onlineBattleMirror";
import type { BattleCombatant } from "@/game/battle/BattleStats";
import type { HudState } from "@/components/game/battle-hud/types";
import type {
    BattleRuleset,
    SimulatorRequest,
    SimulatorRequestedMove,
} from "@/game/battle/pokemonShowdownSimulator";
import type { BattleRenderState, RenderedMoveEffect } from "@/game/battle/BattleRenderer";
import { BattleStageView, EMPTY_COMBATANT } from "@/components/game/online/battle/OnlineBattleCanvas";
import { buildValidatedCombatant, getRenderedCombatant, getPokeballSlots, type ChoiceTarget } from "./typescript/onlineBattleRenderAdapter";
import { buildDisplayMoves, buildOnlineBattleViewModel } from "./typescript/onlineBattleViewModel";
import { useOnlineBattleChoices } from "./typescript/useOnlineBattleChoices";

interface OnlineBattleViewProps {
    role: "host" | "guest";
    battleState: HudState;
    request: SimulatorRequest;
    ownerParty: BattleCombatant[];
    guestParty: BattleCombatant[];
    ownParty: BattleCombatant[];
    ruleset: BattleRuleset;
    playerName: string;
    opponentName: string;
    canvasContainerRef: RefObject<HTMLDivElement>;
    onSubmitChoice: (choice: string) => Promise<void>;
    onLeave: () => void;
    onReturnToRoom: () => void;
}

const EMPTY_MOVE_EFFECT: RenderedMoveEffect = {
    moveName: "",
    moveType: "normal",
    moveCategory: "physical",
    boostStat: "attack",
    from: { x: 0, y: 0 },
    to: { x: 0, y: 0 },
    elapsed: 0,
    duration: 0,
};

function resolveParticipantName(explicitName: string, fallback: string): string {
    const trimmed = explicitName.trim();
    return trimmed.length > 0 ? trimmed : fallback;
}

function resolveEffect(effect: RenderedMoveEffect | null | undefined): RenderedMoveEffect {
    if (!effect) {
        return {
            ...EMPTY_MOVE_EFFECT,
            from: { x: 0, y: 0 },
            to: { x: 0, y: 0 },
        };
    }
    return {
        moveName: effect.moveName,
        moveType: effect.moveType,
        moveCategory: effect.moveCategory,
        boostStat: effect.boostStat,
        from: { x: effect.from.x, y: effect.from.y },
        to: { x: effect.to.x, y: effect.to.y },
        elapsed: effect.elapsed > 0 ? effect.elapsed : 0,
        duration: effect.duration > 0 ? effect.duration : 0,
    };
}

export function OnlineBattleView({
    role,
    battleState,
    request,
    ownerParty,
    guestParty,
    ownParty,
    ruleset,
    playerName,
    opponentName,
    onSubmitChoice,
    onLeave,
    onReturnToRoom,
}: OnlineBattleViewProps) {
    const isGuest = role === "guest";
    const finished = battleState.phase === "finished";
    useEffect(() => {
        if (!isGuest || finished) return;
        const music = new BattleMusicController();
        music.playLoop(ONLINE_BATTLE_MUSIC.src, ONLINE_BATTLE_MUSIC);
        return () => music.destroy();
    }, [isGuest, finished]);

    const baseSelf = useMemo(() => {
        if (isGuest) {
            return guestParty.length > 0 ? guestParty : ownParty;
        }
        return ownerParty.length > 0 ? ownerParty : ownParty;
    }, [isGuest, guestParty, ownerParty, ownParty]);

    const baseFoe = useMemo(() => {
        return isGuest ? ownerParty : guestParty;
    }, [isGuest, ownerParty, guestParty]);

    const choices = useOnlineBattleChoices({
        request,
        ownParty: baseSelf,
        battleState,
        onSubmitChoice,
    });

    const submitted = choices.submitting || choices.submittedForRequest === request;
    const turnPhase =
        battleState.turnPhase.trim().length > 0 ? battleState.turnPhase : "initial";

    const view = useMemo(
        () =>
            buildOnlineBattleViewModel({
                isGuest,
                battleState,
                request,
                baseSelf,
                baseFoe,
                choices,
                submitted,
            }),
        [isGuest, battleState, request, baseSelf, baseFoe, choices, submitted]
    );

    const moves = useMemo(
        () =>
            buildDisplayMoves({
                phase: view.phase,
                locked: view.locked,
                pendingTarget: choices.pendingTarget,
                activeMoves: choices.activeMoves,
                generation: ruleset.generation,
                activeSelfMoves: view.activeSelf.moves,
                fallbackMoves: battleState.moves,
                isGuest,
            }),
        [
            view.phase,
            view.locked,
            choices.pendingTarget,
            choices.activeMoves,
            ruleset.generation,
            view.activeSelf.moves,
            battleState.moves,
            isGuest,
        ]
    );

    const selfName = resolveParticipantName(
        playerName,
        isGuest ? "Convidado" : "Anfitrião"
    );
    const foeName = resolveParticipantName(
        opponentName,
        isGuest ? "Anfitrião" : "Convidado"
    );

    const stageState = useMemo((): BattleRenderState => {
        const canvasPhase =
            view.phase === "targeting" ||
            view.phase === "switching" ||
            view.phase === "finished" ||
            view.phase === "choosing"
                ? view.phase
                : "executing";

        const activeSelfHp =
            view.activeSelf.currentHp;
        const activeSelfMaxHp = view.activeSelf.maxHp;
        const activeFoeHp =
            view.activeFoe.currentHp;
        const activeFoeMaxHp = view.activeFoe.maxHp;

        const level = ruleset.level > 0 ? ruleset.level : 50;

        const resolvedPlayer: BattleCombatant = buildValidatedCombatant({
            base: view.activeSelf,
            fallbackName: selfName,
            level,
            hp: activeSelfHp,
            maxHp: activeSelfMaxHp,
            spriteUrl: view.activeSelf.spriteUrl,
            attack: view.activeSelf.attack,
            defense: view.activeSelf.defense,
            specialAttack: view.activeSelf.specialAttack,
            specialDefense: view.activeSelf.specialDefense,
            speed: view.activeSelf.speed,
        });

        const resolvedEnemy: BattleCombatant = buildValidatedCombatant({
            base: view.activeFoe,
            fallbackName: foeName,
            level,
            hp: activeFoeHp,
            maxHp: activeFoeMaxHp,
            spriteUrl: view.activeFoe.spriteUrl,
            attack: view.activeFoe.attack,
            defense: view.activeFoe.defense,
            specialAttack: view.activeFoe.specialAttack,
            specialDefense: view.activeFoe.specialDefense,
            speed: view.activeFoe.speed,
        });

        const selfIndexes = isGuest ? battleState.enemyActiveIndexes : battleState.playerActiveIndexes;
        const foeIndexes = isGuest ? battleState.playerActiveIndexes : battleState.enemyActiveIndexes;
        const selfSummary = isGuest ? battleState.enemyParty : battleState.playerParty;
        const foeSummary = isGuest ? battleState.playerParty : battleState.enemyParty;
        const selfSecond = selfIndexes[1] ?? -1;
        const foeSecond = foeIndexes[1] ?? -1;

        return {
            width: 800,
            height: 480,
            phase: canvasPhase,
            statusMessage: view.message,
            selectedMoveName: "",
            activePlayerIndex: view.selfIdx >= 0 ? view.selfIdx : 0,
            activeEnemyIndex: view.foeIdx >= 0 ? view.foeIdx : 0,
            player: resolvedPlayer,
            enemy: resolvedEnemy,
            playerSecond: selfSecond >= 0 ? getRenderedCombatant(view.selfParty, selfSummary, selfSecond) : EMPTY_COMBATANT,
            enemySecond: foeSecond >= 0 ? getRenderedCombatant(view.foeParty, foeSummary, foeSecond) : EMPTY_COMBATANT,
            activePlayerSecondIndex: selfSecond,
            activeEnemySecondIndex: foeSecond,
            isDoubles: battleState.isDoubles,
            isGuestControl: isGuest,
            targetOptions: choices.pendingTarget.targets.map(target => ({
                choice: String(target.choice),
                name: target.label,
                side: target.side,
                partyIndex: target.partyIndex,
            })),
            switchOptions: view.switchOptions,
            canCancelSwitch: view.canCancel,
            moves,
            selectedMoveIndex: battleState.selectedMoveIndex,
            canvasControlsVisible: true,
            moveTargetTypes: [],
            moveTargetTypesSecond: [],
            playerPokeballs: getPokeballSlots(selfSummary, selfIndexes),
            enemyPokeballs: getPokeballSlots(foeSummary, foeIndexes),
            shake: isGuest ? swapSideTimers(battleState.shake) : battleState.shake,
            attackTimer: isGuest ? swapSideTimers(battleState.attackTimer) : battleState.attackTimer,
            currentTurn: battleState.currentTurn,
            activeTerrain: battleState.activeTerrain,
            terrainElapsed: battleState.terrainElapsed,
            terrainRemainingTurns: battleState.terrainRemainingTurns,
            activeMoveEffect: resolveEffect(isGuest ? remapMoveEffect(battleState.activeMoveEffect) : battleState.activeMoveEffect),
            introTimer: battleState.introTimer,
            victoryElapsed: battleState.victoryElapsed,
            winnerSide: canvasPhase === "finished" ? (isGuest ? (battleState.winnerSide === "player" ? "enemy" : battleState.winnerSide === "enemy" ? "player" : "none") : battleState.winnerSide) : "none",
            controlsLocked: view.locked,
        };
    }, [battleState, isGuest, view, moves, selfName, foeName, ruleset.level, choices.pendingTarget]);

    return (
        <div className="battle-mobile-stage mx-auto flex w-full min-w-0 max-w-6xl flex-col gap-3 px-2 py-2 sm:px-6">
            <div className="battle-toolbar flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700/80 bg-slate-900/90 px-4 py-2.5 text-xs text-slate-200">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 font-semibold text-emerald-300">
                        BATALHA ONLINE
                    </span>
                    <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-amber-300">
                        Turno: {turnPhase} • Fase: {view.phase}
                    </span>
                    <span className="text-slate-400">•</span>
                    <span>
                        {selfName} ({isGuest ? "Convidado" : "Anfitrião"})
                    </span>
                    <span className="text-slate-400">•</span>
                    <span className="text-slate-300">vs {foeName}</span>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={onReturnToRoom}
                        className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
                    >
                        Voltar à sala
                    </button>
                    <button
                        type="button"
                        onClick={onLeave}
                        className="rounded-lg border border-rose-500/40 bg-rose-950/60 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/70"
                    >
                        Sair da sala
                    </button>
                </div>
            </div>

            <div
                className={
                    isGuest
                        ? "relative rounded-xl shadow-lg ring-2 shadow-cyan-950/40 ring-cyan-400/60"
                        : "relative rounded-xl ring-1 ring-slate-700/60"
                }
            >
                {isGuest ? (
                    <div className="pointer-events-none absolute top-2 right-2 z-10 rounded-md border border-cyan-400/40 bg-cyan-950/85 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-cyan-200 backdrop-blur-sm">
                        Controle do Jogador 2 (Convidado)
                    </div>
                ) : null}
                <BattleStageView
                    perspective={isGuest ? "guest" : "owner"}
                    renderState={stageState}
                    participants={{
                        ownParty: view.selfParty,
                        enemyParty: view.foeParty,
                        ownName: selfName,
                        enemyName: foeName,
                    }}
                    controls={{
                        locked: view.locked,
                        onSelectMove: (idx) => {
                            const reqMove = choices.activeMoves[idx];
                            if (reqMove) {
                                const moveOption: SimulatorRequestedMove = {
                                    move: reqMove.move,
                                    id: reqMove.move.toLowerCase().replace(/[^a-z0-9]/g, ""),
                                    pp: 0,
                                    maxpp: 0,
                                    target: reqMove.target.length > 0 ? reqMove.target : "normal",
                                    disabled: reqMove.disabled,
                                };
                                choices.handleMove(moveOption, idx);
                                return;
                            }
                            const hasConfiguredMove = idx >= 0 && idx < view.activeSelf.moves.length;
                            if (hasConfiguredMove) {
                                const rawSlot = Number(choices.currentSlot);
                                const slot = rawSlot >= 0 ? rawSlot : 0;
                                choices.setChoice(slot, `move ${idx + 1}`);
                            }
                        },
                        onSelectTarget: (idx) => {
                            const pending = choices.pendingTarget;
                            const target: ChoiceTarget | undefined = pending.targets[idx];
                            const rawPendingSlot = Number(
                                (pending as unknown as { slot?: number }).slot
                            );
                            const rawCurrentSlot = Number(choices.currentSlot);
                            const slot =
                                rawPendingSlot >= 0 ? rawPendingSlot : rawCurrentSlot;
                            if (pending.moveIndex < 0 || !target || slot < 0) return;

                            const moveNum = pending.moveIndex + 1;
                            choices.setPendingTarget({
                                slot: -1,
                                moveIndex: -1,
                                targets: [],
                            } as unknown as typeof pending);
                            const suffix = target.choice !== 0 ? ` ${target.choice}` : "";
                            choices.setChoice(slot, `move ${moveNum}${suffix}`);
                        },
                        onRequestSwitch: () => {
                            const rawSlot = Number(choices.currentSlot);
                            const slot = rawSlot >= 0 ? rawSlot : 0;
                            choices.setManualSwitchSlot(slot);
                        },
                        onSelectSwitch: (partyIndex) => choices.handleSwitch(partyIndex),
                        onCancelSwitch: () => choices.setManualSwitchSlot(-1),
                    }}
                />
            </div>
        </div>
    );
}