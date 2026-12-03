"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
    filterLearnableMovesForGeneration,
    isSpeciesAvailableForGeneration,
    type BattleRuleset,
} from "@/game/battle/pokemonShowdownSimulator";
import { ObjectPokemon } from "@/game/pokemon/objectPokemon";
import { TowerBoard } from "@/components/game/tower/TowerBoard";
import { createKantoTowerRun } from "@/game/tower/towerEngine";
import type { TowerRunState } from "@/game/tower/towerTypes";
import { BattleCenterStage } from "./battle-hud/BattleCenterStage";
import { BattlePerspectiveSlot } from "./battle-hud/BattlePerspectiveSlot";
import { SwitchPokemonModal } from "./battle-hud/SwitchPokemonModal";
import { TeamBuilderPanel } from "./team-builder/TeamBuilderPanel";
import { OnlineRoomPanel } from "./online/OnlineRoomPanel";
import { OnlineBattleView } from "./online/OnlineBattleView";
import { extractAvailableMoves, type PokemonMoveOption } from "./team-builder/PokemonActionModal";
import type { SelectablePokemon } from "./team-builder/PartySlotsPreview";
import {
    buildPlayerSwitchMembers,
    MAX_TEAM_SIZE,
    type TowerBattleOverride,
} from "./game-canvas/gameCanvasHelpers";
import { createRoomCode } from "@/game/online/supabaseRoom";
import { useOnlineRoomSession } from "./game-canvas/useOnlineRoomSession";
import { useBattleEngineLifecycle } from "./game-canvas/useBattleEngineLifecycle";

export function GameCanvas() {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    const [mode, setMode] = useState<"setup" | "tower" | "battle" | "onlineBattle">("setup");
    const [towerRun, setTowerRun] = useState<TowerRunState>(() =>
        createKantoTowerRun("Jogador 1", "Jogador 2")
    );
    const [towerBattle, setTowerBattle] = useState<TowerBattleOverride | null>(null);
    const [pool, setPool] = useState<SelectablePokemon[]>([]);
    const [playerTeam, setPlayerTeam] = useState<SelectablePokemon[]>([]);
    const [enemyTeam, setEnemyTeam] = useState<SelectablePokemon[]>([]);
    const [playerMovesBySlot, setPlayerMovesBySlot] = useState<PokemonMoveOption[][]>([]);
    const [enemyMovesBySlot, setEnemyMovesBySlot] = useState<PokemonMoveOption[][]>([]);
    const [battleRuleset, setBattleRuleset] = useState<BattleRuleset>({
        generation: 9,
        format: "singles",
        level: 50,
    });

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [isManualSwitchModalOpen, setIsManualSwitchModalOpen] = useState(false);

    const availablePool = useMemo(
        () =>
            pool.filter((pokemon) =>
                isSpeciesAvailableForGeneration(battleRuleset.generation, pokemon.name)
            ),
        [pool, battleRuleset.generation]
    );

    const {
        onlineRoom,
        onlineRoomRef,
        sceneRef: roomSceneRef,
        stopBattleEngineRef,
        onlineRoomError,
        setOnlineRoomError,
        roomBusy,
        onlineBattleSetup,
        setOnlineBattleSetup,
        onlineBattleRequest,
        setOnlineBattleRequest,
        onlineBattleState,
        updateOnlineRoom,
        sendRoomState,
        ownRoomReady,
        opponentRoomReady,
        connectToRoom,
        leaveOnlineRoom,
        toggleOnlineReady,
        startOnlineBattle,
        invalidateOnlineRoomReady,
        handleRoomSettingsChange,
    } = useOnlineRoomSession({
        mode,
        setMode,
        battleRuleset,
        setBattleRuleset,
        playerTeam,
        playerMovesBySlot,
        setEnemyTeam,
        setEnemyMovesBySlot,
        setIsManualSwitchModalOpen,
    });

    const { sceneRef, hud, startingBattle, stopBattleEngine } = useBattleEngineLifecycle({
        canvasRef,
        mode,
        setMode,
        towerBattle,
        setTowerBattle,
        onlineBattleSetup,
        setOnlineBattleSetup,
        setOnlineBattleRequest: (val) =>
            setOnlineBattleRequest(val as typeof onlineBattleRequest),
        onlineRoomRef,
        updateOnlineRoom,
        sendRoomState,
        setOnlineRoomError,
        setError,
        setIsManualSwitchModalOpen,
        playerTeam,
        enemyTeam,
        playerMovesBySlot,
        enemyMovesBySlot,
        battleRuleset,
    });

    useEffect(() => {
        roomSceneRef.current = sceneRef.current;
        stopBattleEngineRef.current = stopBattleEngine;
    }, [sceneRef, stopBattleEngine, roomSceneRef, stopBattleEngineRef]);

    useEffect(() => {
        let cancelled = false;

        async function loadPool() {
            try {
                setLoading(true);
                setError(null);
                const pokemons = await ObjectPokemon();
                if (cancelled) return;
                if (!pokemons || pokemons.length < 2) {
                    throw new Error("Não foi possível obter Pokémon suficientes.");
                }
                setPool(pokemons);
                setLoading(false);
            } catch (err) {
                if (!cancelled) {
                    setError(err instanceof Error ? err.message : "Erro ao carregar Pokémon.");
                    setLoading(false);
                }
            }
        }

        void loadPool();
        return () => {
            cancelled = true;
            stopBattleEngine();
        };
    }, []);

    const switchMembers = useMemo(
        () => buildPlayerSwitchMembers(hud.playerParty, playerTeam),
        [hud.playerParty, playerTeam]
    );

    const activePlayerSlot = useMemo(() => {
        const idx = hud.playerActiveIndexes[0] ?? 0;
        return hud.playerParty.find((m) => m.index === idx || m.isActive) ?? hud.playerParty[0];
    }, [hud.playerParty, hud.playerActiveIndexes]);

    const activeEnemySlot = useMemo(() => {
        const idx = hud.enemyActiveIndexes[0] ?? 0;
        return hud.enemyParty.find((m) => m.index === idx || m.isActive) ?? hud.enemyParty[0];
    }, [hud.enemyParty, hud.enemyActiveIndexes]);

    const isFinished = hud.phase === "finished";
    const slotHp = (activePlayerSlot as { currentHp?: number } | undefined)?.currentHp;
    const isForcedSwitch =
        !isFinished &&
        ((typeof hud.playerHp === "number" && hud.playerHp <= 0) ||
            (typeof slotHp === "number" && slotHp <= 0));
    const isVoluntarySwitch =
        !isFinished && !isForcedSwitch && (isManualSwitchModalOpen || hud.phase === "switching");
    const isSwitching = !onlineBattleSetup && (isForcedSwitch || isVoluntarySwitch);

    function updateTeamSlot(
        target: "player" | "enemy",
        updater: (
            team: SelectablePokemon[],
            moves: PokemonMoveOption[][]
        ) => { team: SelectablePokemon[]; moves: PokemonMoveOption[][] }
    ) {
        invalidateOnlineRoomReady(target);
        const setTeam = target === "player" ? setPlayerTeam : setEnemyTeam;
        const setMoves = target === "player" ? setPlayerMovesBySlot : setEnemyMovesBySlot;
        setTeam((prevTeam) => {
            let nextMovesResult: PokemonMoveOption[][] = [];
            setMoves((prevMoves) => {
                const res = updater(prevTeam, prevMoves);
                nextMovesResult = res.moves;
                return res.moves;
            });
            const currentMoves = nextMovesResult.length ? nextMovesResult : [];
            void currentMoves;
            return updater(prevTeam, []).team;
        });
    }

    function handleAddPokemon(
        target: "player" | "enemy",
        pokemon: SelectablePokemon,
        selectedMoves: PokemonMoveOption[] = []
    ) {
        const team = target === "player" ? playerTeam : enemyTeam;
        if (team.length >= MAX_TEAM_SIZE) return;
        invalidateOnlineRoomReady(target);
        const setTeam = target === "player" ? setPlayerTeam : setEnemyTeam;
        const setMoves = target === "player" ? setPlayerMovesBySlot : setEnemyMovesBySlot;
        setTeam((prev) => (prev.length >= MAX_TEAM_SIZE ? prev : [...prev, pokemon]));
        setMoves((prev) =>
            prev.length >= MAX_TEAM_SIZE ? prev : [...prev, selectedMoves.slice(0, 4)]
        );
    }

    function handleRemovePokemon(target: "player" | "enemy", index: number) {
        invalidateOnlineRoomReady(target);
        const setTeam = target === "player" ? setPlayerTeam : setEnemyTeam;
        const setMoves = target === "player" ? setPlayerMovesBySlot : setEnemyMovesBySlot;
        setTeam((prev) => prev.filter((_, idx) => idx !== index));
        setMoves((prev) => prev.filter((_, idx) => idx !== index));
    }

    function handleUpdateMoves(
        target: "player" | "enemy",
        index: number,
        moves: PokemonMoveOption[]
    ) {
        invalidateOnlineRoomReady(target);
        const setMoves = target === "player" ? setPlayerMovesBySlot : setEnemyMovesBySlot;
        setMoves((prev) => {
            const next = [...prev];
            next[index] = moves.slice(0, 4);
            return next;
        });
    }

    async function handleRandomizeOne(target: "player" | "enemy") {
        if (!availablePool.length) return;
        const team = target === "player" ? playerTeam : enemyTeam;
        if (team.length >= MAX_TEAM_SIZE) return;

        const chosenPoke = availablePool[Math.floor(Math.random() * availablePool.length)];
        let selectedMoves: Array<{ id: string; name: string }>;
        try {
            selectedMoves = await filterLearnableMovesForGeneration(
                battleRuleset.generation,
                chosenPoke.name,
                extractAvailableMoves(chosenPoke)
            );
        } catch (randomizeError) {
            setError(
                randomizeError instanceof Error
                    ? randomizeError.message
                    : "Não foi possível sortear golpes válidos."
            );
            return;
        }
        if (!selectedMoves.length) {
            setError(`Não há golpes válidos para ${chosenPoke.name} nesta geração.`);
            return;
        }
        handleAddPokemon(target, chosenPoke, selectedMoves);
    }

    function handleClearTeam(target: "player" | "enemy") {
        invalidateOnlineRoomReady(target);
        const setTeam = target === "player" ? setPlayerTeam : setEnemyTeam;
        const setMoves = target === "player" ? setPlayerMovesBySlot : setEnemyMovesBySlot;
        setTeam([]);
        setMoves([]);
    }

    function handleBackFromBattle() {
        setError(null);
        setIsManualSwitchModalOpen(false);
        if (onlineBattleSetup) {
            const room = onlineRoomRef.current;
            if (room?.role === "owner") {
                const nextRoom = {
                    ...room,
                    ownerReady: false,
                    guestReady: false,
                    ownerTeam: null,
                    guestTeam: null,
                };
                updateOnlineRoom(nextRoom);
                void room.connection
                    .send("battle-finished")
                    .then(() => sendRoomState(nextRoom))
                    .catch((leaveError: unknown) =>
                        setOnlineRoomError(
                            leaveError instanceof Error
                                ? leaveError.message
                                : "Não foi possível voltar à sala."
                        )
                    );
            }
            setOnlineBattleSetup(null);
            setOnlineBattleRequest(null);
        }
        stopBattleEngine();

        if (towerBattle) {
            setTowerBattle(null);
            setMode("tower");
            return;
        }
        setMode("setup");
    }

    if (error) {
        return (
            <div className="flex items-center justify-between gap-4 rounded border border-red-500/40 bg-red-950/30 p-4 text-sm text-red-200">
                <p>{error}</p>
                <button
                    type="button"
                    onClick={handleBackFromBattle}
                    className="shrink-0 rounded border border-red-300/40 px-3 py-1.5 font-semibold text-red-100 transition hover:bg-red-900/50"
                >
                    Voltar
                </button>
            </div>
        );
    }

    if (loading) {
        return (
            <div className="w-full rounded border border-slate-800 bg-slate-900/70 p-6 text-center text-sm text-slate-200">
                A carregar dados da PokéAPI...
            </div>
        );
    }

    if (mode === "tower") {
        return (
            <div className="w-full space-y-3 px-4 sm:px-6">
                <div className="flex justify-end">
                    <button
                        type="button"
                        onClick={() => {
                            setTowerBattle(null);
                            setMode("setup");
                        }}
                        className="rounded border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-700"
                    >
                        Voltar à seleção de equipes
                    </button>
                </div>
                <TowerBoard
                    run={towerRun}
                    onUpdateRun={setTowerRun}
                    onStartBattle={({ title, playerId, playerParty, enemyParty, onVictory }) => {
                        setTowerBattle({ title, playerId, playerParty, enemyParty, onVictory });
                        setMode("battle");
                    }}
                />
            </div>
        );
    }

    if (mode === "setup") {
        return (
            <div className="w-full space-y-3 px-4 sm:px-6">
                <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                    <label className="flex flex-col gap-1 text-xs font-semibold text-slate-300">
                        Geração
                        <select
                            value={battleRuleset.generation}
                            disabled={
                                Boolean(onlineRoom) ||
                                playerTeam.length > 0 ||
                                enemyTeam.length > 0
                            }
                            onChange={(event) =>
                                setBattleRuleset((current) => {
                                    const generation = Number(event.target.value);
                                    return {
                                        ...current,
                                        generation,
                                        format: generation < 3 ? "singles" : current.format,
                                    };
                                })
                            }
                            className="rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                        >
                            {Array.from({ length: 9 }, (_, index) => index + 1).map((gen) => (
                                <option key={gen} value={gen}>
                                    Geração {gen}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-semibold text-slate-300">
                        Formato
                        <select
                            value={battleRuleset.format}
                            disabled={Boolean(onlineRoom)}
                            onChange={(event) =>
                                setBattleRuleset((current) => ({
                                    ...current,
                                    format:
                                        event.target.value === "doubles" ? "doubles" : "singles",
                                }))
                            }
                            className="rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                        >
                            <option value="singles">Individual (1×1)</option>
                            <option value="doubles" disabled={battleRuleset.generation < 3}>
                                Dupla (2×2)
                            </option>
                        </select>
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-semibold text-slate-300">
                        Nível
                        <input
                            type="number"
                            min={1}
                            max={100}
                            value={battleRuleset.level ?? 50}
                            disabled={Boolean(onlineRoom)}
                            onChange={(event) =>
                                setBattleRuleset((current) => ({
                                    ...current,
                                    level: Math.max(
                                        1,
                                        Math.min(100, Number(event.target.value) || 50)
                                    ),
                                }))
                            }
                            className="w-24 rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                        />
                    </label>
                    <span className="pb-2 text-xs text-slate-500">
                        {onlineRoom
                            ? "O anfitrião define o formato da sala; as regras ficam travadas durante a preparação."
                            : playerTeam.length > 0 || enemyTeam.length > 0
                                ? "Limpe as equipes para trocar de geração."
                                : "Golpes, espécies e regras limitados pela geração."}
                    </span>
                </div>
                <OnlineRoomPanel
                    roomCode={onlineRoom?.code ?? null}
                    role={onlineRoom?.role ?? null}
                    playerName={onlineRoom?.playerName ?? "Jogador"}
                    opponentName={onlineRoom?.opponentName ?? null}
                    opponentConnected={onlineRoom?.opponentConnected ?? false}
                    ownReady={onlineRoom ? ownRoomReady(onlineRoom) : false}
                    opponentReady={onlineRoom ? opponentRoomReady(onlineRoom) : false}
                    settings={onlineRoom?.settings ?? battleRuleset}
                    busy={roomBusy}
                    canStart={Boolean(
                        onlineRoom?.role === "owner" &&
                        onlineRoom.opponentConnected &&
                        onlineRoom.ownerReady &&
                        onlineRoom.guestReady &&
                        onlineRoom.ownerTeam &&
                        onlineRoom.guestTeam &&
                        !roomBusy
                    )}
                    error={onlineRoomError}
                    onCreate={(name) => {
                        void connectToRoom(createRoomCode(), "owner", name);
                    }}
                    onJoin={(code, name) => {
                        void connectToRoom(code, "guest", name);
                    }}
                    onLeave={() => {
                        void leaveOnlineRoom();
                    }}
                    onSettingsChange={handleRoomSettingsChange}
                    onStart={() => {
                        void startOnlineBattle();
                    }}
                />
                <TeamBuilderPanel
                    pool={availablePool}
                    generation={battleRuleset.generation}
                    minimumTeamSize={
                        (onlineRoom?.settings.format ?? battleRuleset.format) === "doubles"
                            ? 2
                            : 1
                    }
                    playerTeam={playerTeam}
                    enemyTeam={enemyTeam}
                    playerMovesBySlot={playerMovesBySlot}
                    enemyMovesBySlot={enemyMovesBySlot}
                    maxSlots={MAX_TEAM_SIZE}
                    onlineMode={Boolean(onlineRoom)}
                    onlineReady={onlineRoom ? ownRoomReady(onlineRoom) : false}
                    startingBattle={startingBattle || roomBusy}
                    onAddPokemon={handleAddPokemon}
                    onRemovePokemon={handleRemovePokemon}
                    onUpdateMoves={handleUpdateMoves}
                    onRandomizeOne={handleRandomizeOne}
                    onClearTeam={handleClearTeam}
                    onStartBattle={() => {
                        if (onlineRoom) {
                            void toggleOnlineReady();
                            return;
                        }
                        setOnlineBattleSetup(null);
                        setTowerBattle(null);
                        setMode("battle");
                    }}
                />
            </div>
        );
    }

    if (mode === "onlineBattle" && onlineBattleSetup) {
        const isGuestRole = onlineRoom?.role === "guest";
        return (
            <OnlineBattleView
                role={isGuestRole ? "guest" : "host"}
                battleState={onlineBattleState}
                request={onlineBattleRequest}
                ownerParty={onlineBattleSetup.ownerParty}
                guestParty={onlineBattleSetup.guestParty}
                ownParty={
                    isGuestRole
                        ? onlineBattleSetup.guestParty
                        : onlineBattleSetup.ownerParty
                }
                ruleset={onlineBattleSetup.ruleset}
                onSubmitChoice={async (choice) => {
                    const room = onlineRoomRef.current;
                    if (!room || room.role !== "guest") {
                        throw new Error("A conexão com a sala foi encerrada.");
                    }
                    await room.connection.send("opponent-choice", { choice });
                }}
                onLeave={() => {
                    void leaveOnlineRoom();
                }}
                playerName={onlineRoom?.playerName ?? "Player 1"}
                opponentName={onlineRoom?.opponentName ?? "Player 2"}
            />
        );
    }

    return (
        <div className="w-full space-y-3 px-4 sm:px-6">
            <div className="flex items-center justify-between gap-2">
                {towerBattle ? (
                    <span className="text-sm font-bold text-amber-300">
                        {towerBattle.title}
                    </span>
                ) : onlineBattleSetup ? (
                    <span className="text-sm font-bold text-violet-300">
                        Batalha online — você é o anfitrião
                    </span>
                ) : (
                    <span />
                )}

                <div className="flex items-center gap-2">
                    {onlineBattleSetup && (
                        <button
                            type="button"
                            onClick={() => {
                                void leaveOnlineRoom();
                            }}
                            className="rounded border border-red-500/30 bg-slate-800 px-3 py-1.5 text-sm font-semibold text-red-200 transition hover:bg-red-950/40"
                        >
                            Sair da sala
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={handleBackFromBattle}
                        className="rounded border border-slate-700 bg-slate-800 px-3 py-1.5 text-lg font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-700"
                    >
                        {towerBattle
                            ? "Voltar à Torre"
                            : onlineBattleSetup
                                ? "Voltar à sala"
                                : "Voltar à seleção de equipes"}
                    </button>
                </div>
            </div>

            {onlineBattleSetup && onlineRoomError && (
                <p
                    role="alert"
                    className="rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-sm text-red-200"
                >
                    {onlineRoomError}
                </p>
            )}

            <BattleCenterStage
                canvasRef={canvasRef}
                loading={startingBattle}
                perspective="owner"
                isSwitching={isSwitching}
            >
                <BattlePerspectiveSlot
                    side="opponent"
                    spriteUrl={activeEnemySlot?.spriteUrl}
                    label={activeEnemySlot?.name}
                />
                <BattlePerspectiveSlot
                    side="player"
                    spriteUrl={activePlayerSlot?.spriteUrl}
                    label={activePlayerSlot?.name}
                />
            </BattleCenterStage>

            <SwitchPokemonModal
                isOpen={!onlineBattleSetup && isSwitching}
                members={switchMembers}
                forced={isForcedSwitch}
                onClose={() => {
                    if (!isForcedSwitch) {
                        setIsManualSwitchModalOpen(false);
                    }
                }}
                onSelectPokemon={(slotIndex) => {
                    setIsManualSwitchModalOpen(false);
                    sceneRef.current?.switchPlayerPokemon(slotIndex);
                }}
            />
        </div>
    );
}