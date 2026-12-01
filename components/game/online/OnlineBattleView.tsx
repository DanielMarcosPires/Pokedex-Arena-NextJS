"use client";

import { useMemo, useRef, useState } from "react";
import Image from "next/image";
import type { BattleCombatant, PartySlotSummary } from "@/game/battle/BattleStats";
import type { HudState } from "@/components/game/battle-hud/types";
import type { SimulatorRequest, SimulatorRequestedMove } from "@/game/battle/pokemonShowdownSimulator";

interface OnlineBattleViewProps {
    battleState: HudState;
    request: SimulatorRequest | null;
    ownParty: BattleCombatant[];
    onSubmitChoice: (choice: string) => Promise<void>;
    onLeave: () => void;
}

interface ChoiceTarget {
    choice: number;
    label: string;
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
    opponents: PartySlotSummary[],
    opponentActiveIndexes: number[]
): ChoiceTarget[] {
    const targets: ChoiceTarget[] = [];
    const targetFoes = ["normal", "any", "adjacentFoe"].includes(moveTarget);
    const targetAllies = ["normal", "any", "adjacentAlly", "adjacentAllyOrSelf"].includes(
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
            });
        });
    }

    if (targetAllies) {
        const sidePokemon = ownSide ?? [];
        sidePokemon
            .filter((member) => member.active)
            .forEach((member) => {
                const position = sidePokemon
                    .filter((entry) => entry.active)
                    .indexOf(member);
                const isActor = position === actorSlot;
                if (moveTarget === "adjacentAlly" && isActor) return;
                targets.push({
                    choice: position + 1,
                    label: `${getNickname(member.ident)}${isActor ? " (você)" : ""}`,
                });
            });
    }

    return targets;
}

function PartyCard({
    title,
    party,
    accent,
}: {
    title: string;
    party: PartySlotSummary[];
    accent: string;
}) {
    return (
        <section className="rounded-xl border border-slate-700 bg-slate-900/80 p-3">
            <h3 className={`mb-2 text-xs font-black uppercase tracking-wide ${accent}`}>
                {title}
            </h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {party.map((member) => {
                    const health = member.maxHp > 0
                        ? Math.max(0, Math.min(100, (member.currentHp / member.maxHp) * 100))
                        : 0;
                    return (
                        <div
                            key={`${title}-${member.index}`}
                            className={`flex items-center gap-2 rounded-lg border p-2 ${
                                member.isActive
                                    ? "border-amber-400/50 bg-amber-500/10"
                                    : "border-slate-800 bg-slate-950/60"
                            } ${member.fainted ? "opacity-45" : ""}`}
                        >
                            <Image
                                src={member.spriteUrl}
                                alt=""
                                width={40}
                                height={40}
                                unoptimized
                                className="h-10 w-10 object-contain"
                            />
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-bold text-white">
                                    {member.name}
                                </p>
                                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-700">
                                    <div
                                        className={`h-full rounded-full ${
                                            health > 50
                                                ? "bg-emerald-400"
                                                : health > 20
                                                  ? "bg-amber-400"
                                                  : "bg-red-500"
                                        }`}
                                        style={{ width: `${health}%` }}
                                    />
                                </div>
                                <p className="mt-0.5 text-[10px] text-slate-400">
                                    {member.fainted
                                        ? "Derrotado"
                                        : `${Math.max(0, member.currentHp)}/${member.maxHp} HP`}
                                </p>
                            </div>
                        </div>
                    );
                })}
            </div>
        </section>
    );
}

export function OnlineBattleView({
    battleState,
    request,
    ownParty,
    onSubmitChoice,
    onLeave,
}: OnlineBattleViewProps) {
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
        const isAlive = requestedMember
            ? isRequestMemberAvailable(requestedMember.condition)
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
            battleState.playerParty,
            battleState.playerActiveIndexes
        );
        if (!isSpreadOrSelfTarget && targets.length > 1) {
            setPendingTarget({ slot: currentSlot, moveIndex, targets });
            return;
        }

        const selectedTarget = targets.length === 1 ? ` ${targets[0].choice}` : "";
        setChoice(currentSlot, `move ${moveIndex + 1}${selectedTarget}`);
    }

    function handleSwitch(partyIndex: number) {
        if (currentSlot < 0 || usedSwitchIndexes.includes(partyIndex)) return;
        if (activePartyIndexes.has(partyIndex)) return;
        const member = ownParty[partyIndex];
        if (!member || member.currentHp <= 0) return;
        setChoice(currentSlot, `switch ${partyIndex + 1}`);
        setManualSwitchSlot(null);
    }

    const allChoicesSubmitted =
        choices.length > 0 && choices.every((choice) => choice !== null) && !submitting;

    return (
        <div className="mx-auto w-full max-w-6xl space-y-3 rounded-2xl border border-slate-800 bg-slate-950 p-3 text-slate-100 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-violet-300">
                        Batalha online
                    </p>
                    <h2 className="text-lg font-black text-white">
                        {battleState.turnPhase === "final" ? "Fase final" : `Turno ${battleState.turnPhase}`}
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

            <div className="grid gap-3 md:grid-cols-2">
                <PartyCard title="Oponente" party={battleState.playerParty} accent="text-rose-300" />
                <PartyCard title="Seu time" party={battleState.enemyParty} accent="text-sky-300" />
            </div>

            <p className="rounded-lg border border-slate-800 bg-slate-900 px-4 py-3 text-center text-sm text-slate-200">
                {battleState.message || "Aguardando a próxima ação..."}
            </p>

            {request?.teamPreview ? (
                <div className="rounded-xl border border-violet-500/30 bg-violet-950/20 p-4 text-center">
                    <p className="mb-3 text-sm text-slate-200">
                        Sua equipe está pronta. Confirme a ordem padrão para iniciar.
                    </p>
                    <button
                        type="button"
                        disabled={submitting || submittedForRequest === request}
                        onClick={() => void submitIfComplete(choices.length ? choices : ["team " + ownParty.map((_, index) => index + 1).join("")])}
                        className="rounded-lg bg-violet-400 px-5 py-2.5 text-sm font-black text-slate-950 disabled:opacity-50"
                    >
                        Confirmar equipe
                    </button>
                </div>
            ) : request && slotCount > 0 && !allChoicesSubmitted ? (
                <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                    {switchOnly ? (
                        <div>
                            <h3 className="text-sm font-bold text-white">
                                Escolha substituições para os Pokémon derrotados
                            </h3>
                            <p className="mt-1 text-xs text-slate-400">
                                Se dois espaços forem forçados, cada Pokémon reserva só pode entrar uma vez.
                            </p>
                        </div>
                    ) : pendingTarget ? (
                        <div>
                            <h3 className="text-sm font-bold text-white">
                                Escolha o alvo de {activeMoves[pendingTarget.moveIndex]?.move}
                            </h3>
                            <div className="mt-3 flex flex-wrap gap-2">
                                {pendingTarget.targets.map((target) => (
                                    <button
                                        key={`${target.choice}-${target.label}`}
                                        type="button"
                                        onClick={() => {
                                            setChoice(
                                                pendingTarget.slot,
                                                `move ${pendingTarget.moveIndex + 1} ${target.choice}`
                                            );
                                            setPendingTarget(null);
                                        }}
                                        className="rounded-lg border border-amber-400/50 bg-amber-500/10 px-4 py-2 text-sm font-bold text-amber-100 hover:bg-amber-500/20"
                                    >
                                        {target.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    ) : manualSwitchSlot !== null || switchOnly ? (
                        <div>
                            <h3 className="text-sm font-bold text-white">
                                {switchOnly
                                    ? `Escolha a reserva para o espaço ${currentSlot + 1}`
                                    : `Escolha quem entrará no lugar de ${currentPokemonName}`}
                            </h3>
                            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                                {ownParty.map((member, index) => {
                                    const requestEntry = [...activePartyIndexByRequest.entries()].find(
                                        ([, partyIndex]) => partyIndex === index
                                    );
                                    const requestMember = requestEntry
                                        ? partyRequests[requestEntry[0]]
                                        : undefined;
                                    const fainted = requestMember
                                        ? !isRequestMemberAvailable(requestMember.condition)
                                        : member.currentHp <= 0;
                                    const disabled =
                                        fainted ||
                                        activePartyIndexes.has(index) ||
                                        usedSwitchIndexes.includes(index) ||
                                        submitting;
                                    return (
                                        <button
                                            key={`${member.name}-${index}`}
                                            type="button"
                                            disabled={disabled}
                                            onClick={() => handleSwitch(index)}
                                            className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 p-2 text-left transition hover:border-violet-400 disabled:cursor-not-allowed disabled:opacity-35"
                                        >
                                            <Image
                                                src={member.spriteUrl}
                                                alt=""
                                                width={40}
                                                height={40}
                                                unoptimized
                                                className="h-10 w-10 object-contain"
                                            />
                                            <span className="truncate text-xs font-bold text-white">{member.name}</span>
                                        </button>
                                    );
                                })}
                            </div>
                            {switchOnly && availableSwitchIndexes.length === 0 && (
                                <button
                                    type="button"
                                    onClick={() => setChoice(currentSlot, "pass")}
                                    className="mt-3 rounded-lg border border-amber-400/40 px-3 py-2 text-xs font-bold text-amber-100 hover:bg-amber-500/10"
                                >
                                    Não há reserva disponível — passar
                                </button>
                            )}
                            {!switchOnly && (
                                <button
                                    type="button"
                                    onClick={() => setManualSwitchSlot(null)}
                                    className="mt-3 text-xs font-semibold text-slate-400 hover:text-white"
                                >
                                    Voltar aos golpes
                                </button>
                            )}
                        </div>
                    ) : (
                        <div>
                            <h3 className="text-sm font-bold text-white">
                                {request.active?.length === 1
                                    ? `O que ${currentPokemonName} vai fazer?`
                                    : `Ação do espaço ${currentSlot + 1}`}
                            </h3>
                            <div className="mt-3 grid grid-cols-2 gap-2">
                                {activeMoves.map((move, index) => (
                                    <button
                                        key={`${move.id}-${index}`}
                                        type="button"
                                        disabled={move.disabled || move.pp <= 0 || submitting}
                                        onClick={() => handleMove(move, index)}
                                        className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-3 text-left transition hover:border-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
                                    >
                                        <span className="block font-bold text-white">{move.move}</span>
                                        <span className="text-[11px] text-slate-400">
                                            PP {move.pp}/{move.maxpp}
                                        </span>
                                    </button>
                                ))}
                            </div>
                            {!switchOnly && (
                                <button
                                    type="button"
                                    onClick={() => setManualSwitchSlot(currentSlot)}
                                    className="mt-3 rounded-lg border border-slate-700 px-3 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800"
                                >
                                    Trocar Pokémon
                                </button>
                            )}
                        </div>
                    )}
                </div>
            ) : (
                <p className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 text-center text-sm text-slate-400">
                    {battleState.phase === "finished"
                        ? "A batalha terminou. Voltando à sala..."
                        : "Aguardando o anfitrião e o oponente..."}
                </p>
            )}

            {choiceError && (
                <p role="alert" className="rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-sm text-red-200">
                    {choiceError}
                </p>
            )}
        </div>
    );
}
