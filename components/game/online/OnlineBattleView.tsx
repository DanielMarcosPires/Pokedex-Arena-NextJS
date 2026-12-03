"use client";

import { useMemo, type RefObject } from "react";
import type { BattleCombatant, PartySlotSummary } from "@/game/battle/BattleStats";
import type { HudState } from "@/components/game/battle-hud/types";
import type { BattleRuleset, SimulatorRequest } from "@/game/battle/pokemonShowdownSimulator";
import { getBattleMoveForGeneration } from "@/game/battle/pokemonShowdownSimulator";
import type { BattleRenderState, BattleSwitchOption } from "@/game/battle/BattleRenderer";
import type { BattleMove } from "@/game/battle/BattleRules";
import { BattleStageView } from "@/components/game/online/OnlineBattleCanvas";
import { useOnlineBattleChoices } from "./useOnlineBattleChoices";
import { isRequestMemberAvailable, summaryFallbackAlive, type ChoiceTarget } from "./onlineBattleRenderAdapter";

interface OnlineBattleViewProps {
    role?: "host" | "guest";
    battleState: HudState;
    request: SimulatorRequest | null;
    ownerParty?: BattleCombatant[];
    guestParty?: BattleCombatant[];
    ownParty?: BattleCombatant[];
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

function parseHp(condition?: string): { hp: number; maxHp: number } | null {
    if (!condition) return null;
    const text = condition.trim();
    if (!text || text.startsWith("0 ")) return { hp: 0, maxHp: 0 };
    const [cur, max] = text.split(/\s+/)[0]!.split("/").map(Number);
    return Number.isFinite(cur) && Number.isFinite(max) && max > 0
        ? { hp: Math.max(0, cur), maxHp: max }
        : null;
}

function mapParty(
    base: BattleCombatant[],
    summary: PartySlotSummary[],
    activeIdx: number,
    hpFallback: unknown,
    maxHpFallback: unknown,
    condByIdx: Map<number, string>
): BattleCombatant[] {
    return base.map((m, i) => {
        const slot = summary.find((s) => s.index === i) ?? summary[i];
        const slotObj = slot as unknown as Record<string, unknown> | undefined;
        const parsed = parseHp(condByIdx.get(i));
        const maxHp =
            parsed?.maxHp ||
            (typeof slotObj?.maxHp === "number" && slotObj.maxHp > 0 ? slotObj.maxHp : 0) ||
            (i === activeIdx && typeof maxHpFallback === "number" && maxHpFallback > 0 ? maxHpFallback : 0) ||
            m.maxHp ||
            100;
        const rawHp = parsed
            ? parsed.hp
            : typeof slotObj?.hp === "number"
                ? slotObj.hp
                : i === activeIdx && typeof hpFallback === "number"
                    ? hpFallback
                    : m.currentHp ?? m.hp ?? maxHp;
        const hp = Math.min(maxHp, Math.max(0, rawHp));
        return { ...m, name: m.name || "Pokémon", hp, maxHp, currentHp: hp };
    });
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
    onLeaveBattle,
    onReturnToRoom,
    onRematch,
}: OnlineBattleViewProps) {
    const isGuest = role ? role === "guest" : Boolean(guestParty?.length && !ownerParty?.length);
    const baseSelf = useMemo(
        () => (isGuest ? guestParty || ownParty || [] : ownerParty || ownParty || []),
        [isGuest, guestParty, ownerParty, ownParty]
    );
    const baseFoe = useMemo(
        () => (isGuest ? ownerParty || [] : guestParty || []),
        [isGuest, ownerParty, guestParty]
    );

    const choices = useOnlineBattleChoices({ request, ownParty: baseSelf, battleState, onSubmitChoice });
    const submitted = Boolean(request) && (choices.submitting || choices.submittedForRequest === request);
    const canAct = Boolean(request) && !choices.isFinished && !submitted;

    const turnPhase =
        (battleState as unknown as { turnPhase?: "initial" | "resolution" | "final" }).turnPhase ?? "initial";

    const view = useMemo(() => {
        const selfSum = (isGuest ? battleState.enemyParty : battleState.playerParty) ?? [];
        const foeSum = (isGuest ? battleState.playerParty : battleState.enemyParty) ?? [];
        const reqActive = [...choices.activePartyIndexByRequest.entries()].find(
            ([reqIdx]) => choices.partyRequests[reqIdx]?.active
        )?.[1];
        const selfIdx =
            typeof reqActive === "number"
                ? reqActive
                : (isGuest ? battleState.enemyActiveIndexes?.[0] : battleState.playerActiveIndexes?.[0]) ?? 0;
        const foeIdx = (isGuest ? battleState.playerActiveIndexes?.[0] : battleState.enemyActiveIndexes?.[0]) ?? 0;

        const condByIdx = new Map<number, string>();
        for (const [reqIdx, pIdx] of choices.activePartyIndexByRequest.entries()) {
            const cond = choices.partyRequests[reqIdx]?.condition;
            if (cond) condByIdx.set(pIdx, cond);
        }

        const selfParty = mapParty(
            baseSelf,
            selfSum,
            selfIdx,
            isGuest ? battleState.enemyHp : battleState.playerHp,
            isGuest ? battleState.enemyMaxHp : battleState.playerMaxHp,
            condByIdx
        );
        const foeParty = mapParty(
            baseFoe,
            foeSum,
            foeIdx,
            isGuest ? battleState.playerHp : battleState.enemyHp,
            isGuest ? battleState.playerMaxHp : battleState.enemyMaxHp,
            new Map()
        );

        const activeSelf = selfParty[selfIdx] ?? selfParty[0];
        const activeFoe = foeParty[foeIdx] ?? foeParty[0];
        const reqActiveMember = choices.partyRequests.find((m) => m.active);
        const ko =
            choices.isForceSwitch ||
            (reqActiveMember !== undefined && !isRequestMemberAvailable(reqActiveMember.condition)) ||
            (activeSelf?.currentHp ?? activeSelf?.hp ?? 0) <= 0;

        const isBattleFinished = choices.isFinished || battleState.phase === "finished";
        const canOpenSwitch = !isBattleFinished && canAct;

        const forced = canOpenSwitch && ko;
        const voluntary = canOpenSwitch && !forced && choices.canChoose && choices.switchMenuVisible;
        const switching = forced || voluntary;
        const canCancel = voluntary && choices.canCancelSwitch;

        const switchOptions: BattleSwitchOption[] = switching
            ? selfParty.map((m, idx) => {
                const reqEntry = [...choices.activePartyIndexByRequest.entries()].find(([, p]) => p === idx);
                const reqMem = reqEntry ? choices.partyRequests[reqEntry[0]] : undefined;
                const active = choices.activePartyIndexes.has(idx) || Boolean(reqMem?.active);
                const alive = reqMem
                    ? isRequestMemberAvailable(reqMem.condition)
                    : summaryFallbackAlive(selfSum, idx, m) && m.hp > 0;
                const used = choices.usedSwitchIndexes.includes(idx);
                return {
                    partyIndex: idx,
                    name: m.name || "Pokémon",
                    hp: alive ? m.hp : 0,
                    maxHp: m.maxHp,
                    fainted: !alive,
                    active,
                    disabled: active || !alive || used || submitted,
                };
            })
            : [];

        const phase =
            isBattleFinished
                ? "finished"
                : switching
                    ? "switching"
                    : canAct && choices.canChoose
                        ? choices.pendingTarget
                            ? "targeting"
                            : "choosing"
                        : submitted
                            ? "waiting"
                            : isGuest
                                ? battleState.phase === "executing"
                                    ? "executing"
                                    : "waiting"
                                : battleState.phase;

        const name =
            choices.currentPokemonName && choices.currentPokemonName !== "undefined"
                ? choices.currentPokemonName
                : activeSelf?.name || "Pokémon";

        const rawMsg =
            typeof battleState.message === "string" && battleState.message.trim() && battleState.message !== "undefined"
                ? battleState.message
                : "Batalha em andamento...";

        const safeHostMsg =
            isGuest && (rawMsg.startsWith("O que ") || rawMsg.startsWith("Escolhe "))
                ? "A aguardar a ação do turno..."
                : rawMsg;

        const message =
            phase === "finished"
                ? rawMsg
                : forced
                    ? choices.choiceError || `O Pokémon ativo desmaiou. Escolhe quem entra no lugar de ${name}.`
                    : voluntary
                        ? choices.choiceError || `Escolhe quem entra no lugar de ${name}.`
                        : choices.choiceError ||
                        (submitted
                            ? "A aguardar a escolha do adversário..."
                            : canAct && choices.canChoose
                                ? choices.pendingTarget
                                    ? `Escolhe o alvo para ${choices.activeMoves[choices.pendingTarget.moveIndex]?.move ?? "o golpe"}.`
                                    : `O que ${name} vai fazer?`
                                : phase === "waiting"
                                    ? "A aguardar o outro jogador..."
                                    : safeHostMsg);

        return {
            selfParty,
            foeParty,
            selfSum,
            foeSum,
            selfIdx,
            foeIdx,
            activeSelf,
            activeFoe,
            switching,
            canCancel,
            switchOptions,
            phase,
            message,
        };
    }, [isGuest, battleState, baseSelf, baseFoe, choices, canAct, submitted]);

    const moves: BattleMove[] = useMemo(() => {
        if (view.phase === "targeting" && choices.pendingTarget) {
            return choices.pendingTarget.targets.map((t, i) => ({
                id: `target-${i}`,
                name: t.name || `Alvo ${i + 1}`,
                type: "normal",
                category: "status",
                power: 0,
                accuracy: 100,
                description: "Selecionar este alvo.",
            }));
        }
        const gen = ruleset?.generation ?? 9;
        return choices.activeMoves.length
            ? choices.activeMoves.map((m) => getBattleMoveForGeneration(gen, m))
            : view.activeSelf?.moves ?? [];
    }, [view.phase, choices.pendingTarget, choices.activeMoves, ruleset?.generation, view.activeSelf?.moves]);

    const selfName = playerName && playerName !== "undefined" ? playerName : isGuest ? "Convidado" : "Anfitrião";
    const foeName = opponentName && opponentName !== "undefined" ? opponentName : isGuest ? "Anfitrião" : "Convidado";

    const stageState = useMemo(() => {
        const raw = battleState as unknown as Record<string, unknown>;
        return {
            ...battleState,
            width: 800,
            height: 480,
            phase:
                view.phase === "targeting" ||
                    view.phase === "switching" ||
                    view.phase === "finished" ||
                    view.phase === "choosing"
                    ? view.phase
                    : "executing",
            moves,
            player: view.activeSelf,
            enemy: view.activeFoe,
            playerParty: view.selfSum,
            enemyParty: view.foeSum,
            playerPokeballs: isGuest ? raw.enemyPokeballs : raw.playerPokeballs,
            enemyPokeballs: isGuest ? raw.playerPokeballs : raw.enemyPokeballs,
            playerHp: view.activeSelf?.currentHp ?? view.activeSelf?.hp ?? 0,
            playerMaxHp: view.activeSelf?.maxHp ?? 100,
            enemyHp: view.activeFoe?.currentHp ?? view.activeFoe?.hp ?? 0,
            enemyMaxHp: view.activeFoe?.maxHp ?? 100,
            activePlayerIndex: view.selfIdx,
            activeEnemyIndex: view.foeIdx,
            playerActiveIndexes: [view.selfIdx],
            enemyActiveIndexes: [view.foeIdx],
            switchOptions: view.switchOptions,
            canCancelSwitch: view.canCancel,
            message: view.message,
            statusMessage: view.message,
        } as unknown as BattleRenderState;
    }, [battleState, isGuest, view, moves]);

    const onLeaveFn = onLeave ?? onLeaveBattle ?? (() => { });

    return (
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-3 py-3 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700/80 bg-slate-900/90 px-4 py-2.5 text-xs text-slate-200">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 font-semibold text-emerald-300">BATALHA ONLINE</span>
                    <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-amber-300">
                        Turno: {turnPhase} • Fase: {view.phase}
                    </span>
                    <span className="text-slate-400">•</span>
                    <span>{selfName} ({isGuest ? "Convidado" : "Anfitrião"})</span>
                    <span className="text-slate-400">•</span>
                    <span className="text-slate-300">vs {foeName}</span>
                </div>
                <div className="flex items-center gap-2">
                    {onReturnToRoom && (!isGuest || view.phase === "finished") && (
                        <button type="button" onClick={onReturnToRoom} className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700">
                            Voltar à sala
                        </button>
                    )}
                    <button type="button" onClick={onLeaveFn} className="rounded-lg border border-rose-500/40 bg-rose-950/60 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/70">
                        Sair da sala
                    </button>
                </div>
            </div>

            <div className="relative">
                <BattleStageView
                    perspective={isGuest ? "guest" : "owner"}
                    renderState={stageState}
                    participants={{ ownParty: view.selfParty, enemyParty: view.foeParty, ownName: selfName, enemyName: foeName }}
                    controls={{
                        locked: !canAct || !choices.canChoose,
                        onSelectMove: (idx) => {
                            const move = choices.activeMoves[idx];
                            if (move) choices.handleMove(move, idx);
                        },
                        onSelectTarget: (idx) => {
                            const target: ChoiceTarget | undefined = choices.pendingTarget?.targets[idx];
                            if (!choices.pendingTarget || !target || choices.currentSlot < 0) return;
                            const moveNum = choices.pendingTarget.moveIndex + 1;
                            choices.setPendingTarget(null);
                            choices.setChoice(
                                choices.currentSlot,
                                target.choice !== undefined ? `move ${moveNum} ${target.choice}` : `move ${moveNum}`
                            );
                        },
                        onRequestSwitch: () => choices.setManualSwitchSlot(choices.currentSlot),
                        onSelectSwitch: (partyIndex) => {
                            console.log("[OnlineBattleView onSelectSwitch]", partyIndex);
                            choices.handleSwitch(partyIndex);
                        },
                        onCancelSwitch: () => choices.setManualSwitchSlot(null),
                    }}
                />

                {view.phase === "finished" && (
                    <div className="absolute inset-0 z-20 flex items-center justify-center rounded bg-slate-950/75 p-4 backdrop-blur-sm">
                        <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 text-center shadow-2xl">
                            <p className="text-xs font-bold uppercase tracking-wider text-amber-300">Fim da batalha</p>
                            <h2 className="mt-1 text-xl font-bold text-white">{view.message}</h2>
                            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                                {!isGuest && onRematch && (
                                    <button type="button" onClick={onRematch} className="rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400">
                                        Jogar novamente
                                    </button>
                                )}
                                {onReturnToRoom && (
                                    <button type="button" onClick={onReturnToRoom} className="rounded-xl border border-slate-600 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700">
                                        Voltar à sala
                                    </button>
                                )}
                                <button type="button" onClick={onLeaveFn} className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800">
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