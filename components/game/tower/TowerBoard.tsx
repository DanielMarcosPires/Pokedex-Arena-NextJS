"use client";

import React, { useState } from "react";
import type { BattleCombatant } from "@/game/battle/BattleStats";
import { KANTO_STARTERS } from "@/game/tower/kantoTowerData";
import {
    attemptWildCapture,
    completeCurrentFloor,
    moveToUnlockedFloor,
    rollWildEncounter,
    savePlayerSnapshot,
    selectExclusiveStarter,
    swapPartyAndPc,
} from "@/game/tower/towerEngine";
import type { TowerFloor, TowerRunState, WildEncounterEntry } from "@/game/tower/towerTypes";
import { buildCombatantFromPokeApi } from "@/game/tower/towerCombatantBuilder";
import { evolveCombatant, findEvolutionForCombatant } from "@/game/tower/towerEvolution";

export interface TowerBoardProps {
    run: TowerRunState;
    onUpdateRun: React.Dispatch<React.SetStateAction<TowerRunState>>;
    onStartBattle: (config: {
        title: string;
        playerId: "p1" | "p2";
        playerParty: BattleCombatant[];
        enemyParty: BattleCombatant[];
        aiTier: "basic" | "tactical" | "boss" | "player";
        onVictory: (updatedPlayerParty?: BattleCombatant[]) => void;
    }) => void;
}

export function TowerBoard({ run, onUpdateRun, onStartBattle }: TowerBoardProps) {
    const [activePlayerId, setActivePlayerId] = useState<"p1" | "p2">("p1");
    const [busy, setBusy] = useState(false);
    const [logMessage, setLogMessage] = useState(
        "Andar 1: os dois jogadores devem escolher iniciais diferentes para abrir a Torre de Kanto."
    );
    const [activeWild, setActiveWild] = useState<{
        entry: WildEncounterEntry;
        combatant: BattleCombatant;
    } | null>(null);
    const [selectedPartySlot, setSelectedPartySlot] = useState(0);

    const player = run.players[activePlayerId];
    const otherPlayer = run.players[activePlayerId === "p1" ? "p2" : "p1"];
    const currentFloor: TowerFloor =
        run.floors.find((f) => f.id === player.currentFloorId) ?? run.floors[0];

    const estimatedLevel = Math.max(
        5,
        currentFloor.order * 6 + player.completedFloorIds.length * 2
    );

    const cloneRun = (prev: TowerRunState): TowerRunState => ({
        ...prev,
        players: {
            p1: {
                ...prev.players.p1,
                unlockedFloorIds: [...prev.players.p1.unlockedFloorIds],
                completedFloorIds: [...prev.players.p1.completedFloorIds],
                wildEncountersUsedByFloor: { ...prev.players.p1.wildEncountersUsedByFloor },
                party: [...prev.players.p1.party],
                pcBox: [...prev.players.p1.pcBox],
            },
            p2: {
                ...prev.players.p2,
                unlockedFloorIds: [...prev.players.p2.unlockedFloorIds],
                completedFloorIds: [...prev.players.p2.completedFloorIds],
                wildEncountersUsedByFloor: { ...prev.players.p2.wildEncountersUsedByFloor },
                party: [...prev.players.p2.party],
                pcBox: [...prev.players.p2.pcBox],
            },
        },
        latestSnapshots: { ...prev.latestSnapshots },
    });

    async function handlePickStarter(speciesId: number, name: string, type: string) {
        if (busy) return;
        setBusy(true);
        try {
            const combatant = await buildCombatantFromPokeApi(speciesId, name, 5, [type]);
            let outcomeMessage: string | null = null;

            onUpdateRun((prev) => {
                const next = cloneRun(prev);
                const res = selectExclusiveStarter(next, activePlayerId, speciesId, combatant);
                if (!res.ok) {
                    outcomeMessage = res.reason ?? "Escolha inválida.";
                    return prev;
                }
                outcomeMessage = `${next.players[activePlayerId].name} escolheu ${name}!`;
                return next;
            });

            if (outcomeMessage) {
                setLogMessage(outcomeMessage);
            }
        } finally {
            setBusy(false);
        }
    }

    function handleMoveFloor(floorId: string) {
        setActiveWild(null);
        onUpdateRun((prev) => {
            const next = cloneRun(prev);
            const res = moveToUnlockedFloor(next, activePlayerId, floorId);
            if (!res.ok) {
                setLogMessage(res.reason ?? "Andar bloqueado.");
                return prev;
            }
            const target = next.floors.find((f) => f.id === floorId);
            setLogMessage(`${next.players[activePlayerId].name} foi para ${target?.name ?? floorId}.`);
            return next;
        });
    }

    function handleAdvanceFloor(targetPlayerId: "p1" | "p2", updatedParty?: BattleCombatant[]) {
        setActiveWild(null);
        onUpdateRun((prev) => {
            const next = cloneRun(prev);
            const p = next.players[targetPlayerId];

            if (updatedParty && updatedParty.length > 0) {
                p.party = updatedParty.map((mon) => ({
                    ...mon,
                    currentHp: mon.currentHp > 0 ? mon.currentHp : mon.maxHp,
                }));
            }

            const currentIdx = next.floors.findIndex((f) => f.id === p.currentFloorId);
            const nextFloor = completeCurrentFloor(next, targetPlayerId);

            if (!nextFloor) {
                next.championPlayerId = targetPlayerId;
                setLogMessage(`🏆 ${p.name} conquistou o topo da Torre!`);
            } else {
                if (!p.unlockedFloorIds.includes(nextFloor.id)) {
                    p.unlockedFloorIds.push(nextFloor.id);
                }
                p.currentFloorId = nextFloor.id;
                setLogMessage(
                    `${p.name} venceu no andar ${currentIdx + 1} e desbloqueou ${nextFloor.name}!`
                );
            }
            return next;
        });
    }

    async function handleEvolvePartySlot(slotIndex: number) {
        if (busy) return;
        const targetMon = player.party[slotIndex];
        if (!targetMon) return;

        const rule = findEvolutionForCombatant(targetMon, estimatedLevel);
        if (!rule) {
            setLogMessage(`${targetMon.name} ainda não atingiu o requisito de evolução.`);
            return;
        }

        setBusy(true);
        try {
            const evolved = await evolveCombatant(targetMon, rule, estimatedLevel);
            onUpdateRun((prev) => {
                const next = cloneRun(prev);
                next.players[activePlayerId].party[slotIndex] = evolved;
                savePlayerSnapshot(next, activePlayerId);
                setLogMessage(`✨ ${targetMon.name} evoluiu para ${evolved.name}!`);
                return next;
            });
        } finally {
            setBusy(false);
        }
    }

    async function handleExploreWild() {
        if (busy || !currentFloor.wildPool?.length) return;
        setBusy(true);
        try {
            const rolled = rollWildEncounter(run, activePlayerId);
            if (!rolled.encounter) {
                setLogMessage("Sem mais encontros selvagens disponíveis neste andar.");
                return;
            }

            const level =
                rolled.encounter.minLevel +
                Math.floor(
                    Math.random() * (rolled.encounter.maxLevel - rolled.encounter.minLevel + 1)
                );
            const wildCombatant = await buildCombatantFromPokeApi(
                rolled.encounter.speciesId,
                rolled.encounter.name,
                level
            );

            onUpdateRun((prev) => {
                const next = cloneRun(prev);
                const floorId = next.players[activePlayerId].currentFloorId;
                next.players[activePlayerId].wildEncountersUsedByFloor[floorId] =
                    (next.players[activePlayerId].wildEncountersUsedByFloor[floorId] ?? 0) + 1;
                return next;
            });

            setActiveWild({ entry: rolled.encounter, combatant: wildCombatant });
            setLogMessage(
                `Um ${wildCombatant.name} selvagem apareceu! (${rolled.remaining} encontros restantes)`
            );
        } finally {
            setBusy(false);
        }
    }

    function handleThrowPokeball() {
        if (!activeWild) return;
        onUpdateRun((prev) => {
            const next = cloneRun(prev);
            const res = attemptWildCapture(
                next,
                activePlayerId,
                activeWild.combatant,
                activeWild.entry
            );

            if (res.status === "captured-party") {
                setLogMessage(`${activeWild.combatant.name} foi capturado e entrou na equipe!`);
                setActiveWild(null);
            } else if (res.status === "captured-pc") {
                setLogMessage(
                    `Equipe cheia! ${activeWild.combatant.name} foi enviado direto para o PC.`
                );
                setActiveWild(null);
            } else if (res.status === "fled") {
                setLogMessage(`${activeWild.combatant.name} fugiu!`);
                setActiveWild(null);
            } else if (res.status === "no-pokeballs") {
                setLogMessage("Você não tem Pokébolas sobrando!");
            } else {
                setLogMessage(`${activeWild.combatant.name} escapou da Pokébola!`);
            }
            return next;
        });
    }

    function handleSwapPc(pcIndex: number) {
        onUpdateRun((prev) => {
            const next = cloneRun(prev);
            const ok = swapPartyAndPc(next, activePlayerId, selectedPartySlot, pcIndex);
            if (ok) {
                setLogMessage("Troca realizada entre a equipe ativa e o PC!");
            }
            return next;
        });
    }

    async function handleLaunchFloorBattle() {
        if (busy || player.party.length === 0) return;
        setBusy(true);
        try {
            const battlePlayerId = activePlayerId;

            if (
                currentFloor.type === "starter-draft" ||
                currentFloor.type === "rival-encounter" ||
                currentFloor.type === "champion-finale"
            ) {
                const isLivePvp =
                    otherPlayer.currentFloorId === currentFloor.id && otherPlayer.party.length > 0;
                const opponentParty = isLivePvp
                    ? otherPlayer.party
                    : run.latestSnapshots[otherPlayer.playerId]?.party ?? otherPlayer.party;

                if (opponentParty.length === 0) {
                    setLogMessage("O outro jogador ainda não montou equipe para o confronto.");
                    return;
                }

                onStartBattle({
                    title: `${currentFloor.name} — ${player.name} vs ${otherPlayer.name}`,
                    playerId: battlePlayerId,
                    playerParty: player.party,
                    enemyParty: opponentParty,
                    aiTier: isLivePvp ? "player" : "tactical",
                    onVictory: (updatedParty) => handleAdvanceFloor(battlePlayerId, updatedParty),
                });
                return;
            }

            const trainer = currentFloor.npcTrainers?.[0];
            if (!trainer) {
                handleAdvanceFloor(battlePlayerId);
                return;
            }

            const enemyTeam = await Promise.all(
                trainer.teamSpeciesIds.map((spId) =>
                    buildCombatantFromPokeApi(spId, `Pokémon #${spId}`, trainer.level)
                )
            );

            onStartBattle({
                title: `${currentFloor.name} — vs ${trainer.name}`,
                playerId: battlePlayerId,
                playerParty: player.party,
                enemyParty: enemyTeam,
                aiTier: trainer.aiTier,
                onVictory: (updatedParty) => handleAdvanceFloor(battlePlayerId, updatedParty),
            });
        } finally {
            setBusy(false);
        }
    }

    const usedWild = player.wildEncountersUsedByFloor[currentFloor.id] ?? 0;
    const maxWild = currentFloor.maxWildEncounters ?? 0;

    return (
        <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/90 p-5 text-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-amber-400">
                        Modo Torre • Região {run.region.toUpperCase()}
                    </p>
                    <h2 className="text-lg font-bold text-white">{currentFloor.name}</h2>
                    <p className="text-xs text-slate-300">{currentFloor.description}</p>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            setActivePlayerId("p1");
                            setActiveWild(null);
                        }}
                        className={`rounded-lg border px-3.5 py-2 text-xs font-bold transition ${
                            activePlayerId === "p1"
                                ? "border-sky-400 bg-sky-500/25 text-sky-100"
                                : "border-slate-700 bg-slate-800 text-slate-300"
                        }`}
                    >
                        Jogador 1 ({run.players.p1.party.length}/6)
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setActivePlayerId("p2");
                            setActiveWild(null);
                        }}
                        className={`rounded-lg border px-3.5 py-2 text-xs font-bold transition ${
                            activePlayerId === "p2"
                                ? "border-rose-400 bg-rose-500/25 text-rose-100"
                                : "border-slate-700 bg-slate-800 text-slate-300"
                        }`}
                    >
                        Jogador 2 ({run.players.p2.party.length}/6)
                    </button>
                </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950/70 px-4 py-2.5 text-xs text-amber-200">
                {logMessage} • Pokébolas de {player.name}: <strong>{player.pokeballs}</strong>
            </div>

            {currentFloor.type === "starter-draft" && !player.starterSpeciesId && (
                <div className="space-y-2 rounded-lg border border-sky-500/30 bg-sky-950/20 p-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
                        Escolha seu Inicial (não pode repetir o do outro jogador)
                    </p>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        {KANTO_STARTERS.map((starter) => {
                            const takenByOther = otherPlayer.starterSpeciesId === starter.speciesId;
                            return (
                                <button
                                    key={starter.speciesId}
                                    type="button"
                                    disabled={busy || takenByOther}
                                    onClick={() =>
                                        handlePickStarter(starter.speciesId, starter.name, starter.type)
                                    }
                                    className="rounded-lg border border-slate-700 bg-slate-900 p-3 text-left transition hover:border-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    <div className="text-sm font-bold text-white">{starter.name}</div>
                                    <div className="text-[11px] uppercase text-slate-400">
                                        {takenByOther ? "Escolhido pelo rival" : `Tipo: ${starter.type}`}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/60 p-3.5">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Andares (Subir / Descer Liberados)
                    </div>
                    <div className="space-y-1.5">
                        {run.floors.map((floor) => {
                            const unlocked = player.unlockedFloorIds.includes(floor.id);
                            const isCurrent = floor.id === currentFloor.id;
                            const p1Here = run.players.p1.currentFloorId === floor.id;
                            const p2Here = run.players.p2.currentFloorId === floor.id;

                            return (
                                <button
                                    key={floor.id}
                                    type="button"
                                    disabled={!unlocked}
                                    onClick={() => handleMoveFloor(floor.id)}
                                    className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-xs transition ${
                                        isCurrent
                                            ? "border-amber-400/70 bg-amber-500/15 text-white"
                                            : unlocked
                                              ? "border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500"
                                              : "border-slate-800/60 bg-slate-950/40 text-slate-600"
                                    } disabled:cursor-not-allowed`}
                                >
                                    <span className="truncate font-medium">{floor.name}</span>
                                    <span className="ml-2 flex shrink-0 gap-1 text-[10px] font-bold">
                                        {p1Here && (
                                            <span className="rounded bg-sky-500/30 px-1.5 py-0.5 text-sky-200">
                                                P1
                                            </span>
                                        )}
                                        {p2Here && (
                                            <span className="rounded bg-rose-500/30 px-1.5 py-0.5 text-rose-200">
                                                P2
                                            </span>
                                        )}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="space-y-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3.5">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Ações do Andar
                    </div>

                    <button
                        type="button"
                        disabled={busy || player.party.length === 0}
                        onClick={handleLaunchFloorBattle}
                        className="w-full rounded-lg border border-emerald-400/60 bg-emerald-600/25 px-4 py-3 text-sm font-bold text-emerald-100 transition hover:bg-emerald-600/35 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        Iniciar Confronto do Andar
                    </button>

                    {currentFloor.wildPool && currentFloor.wildPool.length > 0 && (
                        <div className="space-y-2 rounded-md border border-slate-800 bg-slate-900/80 p-3">
                            <div className="flex items-center justify-between text-xs text-slate-300">
                                <span>Encontros Selvagens</span>
                                <span>
                                    {usedWild}/{maxWild}
                                </span>
                            </div>

                            {!activeWild ? (
                                <button
                                    type="button"
                                    disabled={busy || usedWild >= maxWild}
                                    onClick={handleExploreWild}
                                    className="w-full rounded-md border border-sky-400/50 bg-sky-600/20 px-3 py-2 text-xs font-bold text-sky-100 transition hover:bg-sky-600/30 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    Procurar Pokémon Selvagem
                                </button>
                            ) : (
                                <div className="space-y-2 rounded border border-amber-400/40 bg-amber-950/20 p-2.5">
                                    <div className="text-xs font-bold text-amber-200">
                                        {activeWild.combatant.name}
                                    </div>
                                    <div className="flex gap-2">
                                        <button
                                            type="button"
                                            onClick={handleThrowPokeball}
                                            className="flex-1 rounded bg-rose-600/35 px-2.5 py-1.5 text-xs font-bold text-rose-100 hover:bg-rose-600/50"
                                        >
                                            Lançar Pokébola
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setActiveWild(null)}
                                            className="rounded bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-700"
                                        >
                                            Fugir
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <div className="space-y-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3.5">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Equipe Ativa ({player.party.length}/6) & PC ({player.pcBox.length})
                    </div>

                    <div className="space-y-1.5">
                        {player.party.map((member, idx) => {
                            const evoRule = findEvolutionForCombatant(member, estimatedLevel);

                            return (
                                <div
                                    key={member.id}
                                    className={`flex items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-xs ${
                                        selectedPartySlot === idx
                                            ? "border-sky-400 bg-sky-500/15 text-white"
                                            : "border-slate-800 bg-slate-900 text-slate-300"
                                    }`}
                                >
                                    <button
                                        type="button"
                                        onClick={() => setSelectedPartySlot(idx)}
                                        className="flex flex-1 items-center justify-between text-left"
                                    >
                                        <span>{member.name}</span>
                                        <span className="text-[11px] text-emerald-300">
                                            {member.currentHp}/{member.maxHp} HP
                                        </span>
                                    </button>

                                    {evoRule && (
                                        <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => handleEvolvePartySlot(idx)}
                                            className="rounded bg-amber-500/25 px-2 py-0.5 text-[10px] font-bold text-amber-200 hover:bg-amber-500/40"
                                        >
                                            Evoluir → {evoRule.toName}
                                        </button>
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    {player.pcBox.length > 0 && (
                        <div className="space-y-1.5 border-t border-slate-800 pt-2">
                            <div className="text-[11px] font-bold uppercase text-amber-300">
                                PC de {player.name} (clique para trocar com slot #{selectedPartySlot + 1})
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {player.pcBox.map((pcMon, pcIdx) => (
                                    <button
                                        key={pcMon.id}
                                        type="button"
                                        onClick={() => handleSwapPc(pcIdx)}
                                        className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200 hover:border-amber-400"
                                    >
                                        {pcMon.name}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}