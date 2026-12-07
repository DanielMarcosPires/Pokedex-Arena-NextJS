"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { ObjectPokemon } from "@/game/pokemon/objectPokemon";
import type { BattleRuleset } from "@/game/battle/pokemonShowdownSimulator";
import { TeamBuilderPanel } from "./team-builder/TeamBuilderPanel";
import { OnlineRoomPanel } from "./online/battle/OnlineRoomPanel";
import { OnlineBattleView } from "./online/battle/OnlineBattleView";
import type { SelectablePokemon } from "./team-builder/PartySlotsPreview";
import { MAX_TEAM_SIZE, type TowerBattleOverride } from "./game-canvas/gameCanvasHelpers";
import { createRoomCode } from "@/game/online/supabaseRoom";
import { useOnlineRoomSession } from "./game-canvas/useOnlineRoomSession";
import {
    useBattleEngineLifecycle,
    type BattleRequestPayload,
} from "./game-canvas/useBattleEngineLifecycle";
import { useTeamBuilderState } from "./game-canvas/useTeamBuilderState";
import { BattleArenaStage } from "./game-canvas/BattleArenaStage";
import {
    isActiveRoomSession,
    type ActiveOnlineRoomSession,
    type OnlineBattleSetupState,
    type OnlineRoomSession,
    type ParticipantReadiness,
} from "./game-canvas/onlineRoomValidation";
import type { BattleCombatant } from "@/game/battle/BattleStats";

interface ErrorLike {
    message: string;
}

const DEFAULT_RULESET: BattleRuleset = {
    generation: 9,
    format: "singles",
    level: 50,
};

const GENERATION_OPTIONS: number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];

const EMPTY_TOWER_BATTLE: TowerBattleOverride = {
    title: "",
    playerId: "p1",
    playerParty: [],
    enemyParty: [],
    onVictory: (_updatedPlayerParty: BattleCombatant[], _didWin: boolean): void => {},
};

const IDLE_ONLINE_SETUP: OnlineBattleSetupState = {
    active: false,
};

const EMPTY_BATTLE_REQUEST: BattleRequestPayload = {};

function hasTowerBattle(override: TowerBattleOverride): boolean {
    return (
        override.title.trim().length > 0 ||
        override.enemyParty.length > 0 ||
        override.playerParty.length > 0
    );
}

function hasOnlineBattleSetup(setup: OnlineBattleSetupState): boolean {
    return (
        setup.active &&
        (setup.ownerParty.length > 0 || setup.guestParty.length > 0)
    );
}

function formatCaughtError(caught: ErrorLike, fallback: string): string {
    const message = typeof caught.message === "string" ? caught.message.trim() : "";
    return message.length > 0 ? message : fallback;
}

function resolveNullableText(value: string | null, fallback: string): string {
    if (value === null) return fallback;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : fallback;
}

function getReadyTeam(readiness: ParticipantReadiness): BattleCombatant[] {
    return readiness.ready ? readiness.team : [];
}

function clearRoomReadiness(room: ActiveOnlineRoomSession): ActiveOnlineRoomSession {
    const unready: ParticipantReadiness = { ready: false };
    return {
        ...room,
        ownerState: unready,
        guestState: unready,
    };
}

function normalizeSelectablePool(
    rawItems: Awaited<ReturnType<typeof ObjectPokemon>>
): SelectablePokemon[] {
    const normalized: SelectablePokemon[] = [];
    for (let i = 0; i < rawItems.length; i += 1) {
        const item = rawItems[i];
        const rawId =
            typeof item.id === "number" || typeof item.id === "string"
                ? String(item.id).trim()
                : "";
        const resolvedId = rawId.length > 0 ? rawId : String(i + 1);
        const itemRecord = item as unknown as {
            species?: string;
            spriteUrl?: string;
        };
        const resolvedSpecies =
            typeof itemRecord.species === "string" &&
            itemRecord.species.trim().length > 0
                ? itemRecord.species.trim()
                : item.name;
        const resolvedSpriteUrl =
            typeof itemRecord.spriteUrl === "string"
                ? itemRecord.spriteUrl.trim()
                : "";

        normalized.push({
            id: resolvedId,
            name: item.name,
            species: resolvedSpecies,
            types: item.types,
            moves: item.moves,
            spriteUrl: resolvedSpriteUrl,
            sprites: item.sprites,
            getSprites: item.getSprites,
            stats: item.stats,
        });
    }
    return normalized;
}

export function GameCanvas() {
    const canvasRef = useRef<HTMLCanvasElement>(null!);
    const onlineBattleCanvasContainerRef = useRef<HTMLDivElement>(null!);
    const invalidateOnlineRoomReadyRef = useRef<(target: "player" | "enemy") => void>(
        () => {}
    );

    const [mode, setMode] = useState<"setup" | "tower" | "battle" | "onlineBattle">("setup");
    const [towerBattle, setTowerBattle] =
        useState<TowerBattleOverride>(EMPTY_TOWER_BATTLE);
    const [pool, setPool] = useState<SelectablePokemon[]>([]);
    const [battleRuleset, setBattleRuleset] = useState<BattleRuleset>(DEFAULT_RULESET);
    const [onlineBattleSetup, setOnlineBattleSetup] =
        useState<OnlineBattleSetupState>(IDLE_ONLINE_SETUP);
    const [onlineBattleRequest, setOnlineBattleRequest] =
        useState<BattleRequestPayload>(EMPTY_BATTLE_REQUEST);

    const [showOnlineLobby, setShowOnlineLobby] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [isManualSwitchModalOpen, setIsManualSwitchModalOpen] = useState(false);

    const handleNullableError: Dispatch<SetStateAction<string | null>> = (nextValue) => {
        if (typeof nextValue === "function") {
            setError((prev) => {
                const resolved = nextValue(prev.length > 0 ? prev : null);
                return resolveNullableText(resolved, "");
            });
            return;
        }
        setError(resolveNullableText(nextValue, ""));
    };

    const teamState = useTeamBuilderState({
        pool,
        ruleset: battleRuleset,
        onBeforeTeamChange: (target) => invalidateOnlineRoomReadyRef.current(target),
        onError: (msg: string) => setError(resolveNullableText(msg, "")),
    });

    const {
        onlineRoom,
        onlineRoomRef,
        sceneStateRef: roomSceneStateRef,
        stopBattleEngineRef,
        onlineRoomError,
        setOnlineRoomError,
        roomBusy,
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
        playerTeam: teamState.playerTeam,
        playerMovesBySlot: teamState.playerMovesBySlot,
        setEnemyTeam: teamState.setEnemyTeam,
        setEnemyMovesBySlot: teamState.setEnemyMovesBySlot,
        setIsManualSwitchModalOpen,
    });

    invalidateOnlineRoomReadyRef.current = invalidateOnlineRoomReady;

    const handleNullableRoomError: Dispatch<SetStateAction<string | null>> = (
        nextValue
    ) => {
        if (typeof nextValue === "function") {
            setOnlineRoomError((prev) => {
                const resolved = nextValue(
                    prev !== null && prev.length > 0 ? prev : null
                );
                return resolveNullableText(resolved, "");
            });
            return;
        }
        setOnlineRoomError(resolveNullableText(nextValue, ""));
    };

    const { sceneRef, hud, startingBattle, stopBattleEngine } = useBattleEngineLifecycle({
        canvasRef,
        mode,
        setMode,
        towerBattle,
        setTowerBattle,
        onlineBattleSetup,
        setOnlineBattleSetup,
        setOnlineBattleRequest,
        onlineRoomRef,
        updateOnlineRoom: updateOnlineRoom as unknown as (
            updater:
                | OnlineRoomSession
                | ((current: OnlineRoomSession) => OnlineRoomSession)
        ) => OnlineRoomSession,
        sendRoomState: sendRoomState as unknown as (
            room: OnlineRoomSession
        ) => Promise<void>,
        setOnlineRoomError: handleNullableRoomError as unknown as Dispatch<
            SetStateAction<string>
        >,
        setError: handleNullableError as unknown as Dispatch<SetStateAction<string>>,
        setIsManualSwitchModalOpen,
        playerTeam: teamState.playerTeam,
        enemyTeam: teamState.enemyTeam,
        playerMovesBySlot: teamState.playerMovesBySlot,
        enemyMovesBySlot: teamState.enemyMovesBySlot,
        battleRuleset,
    });

    useEffect(() => {
        stopBattleEngineRef.current = stopBattleEngine;
    }, [stopBattleEngine, stopBattleEngineRef]);

    useEffect(() => {
        let cancelled = false;

        async function loadPool(): Promise<void> {
            try {
                setLoading(true);
                setError("");
                const pokemons = await ObjectPokemon();
                if (cancelled) return;
                if (pokemons.length < 2) {
                    throw new Error("Não foi possível obter Pokémon suficientes.");
                }
                setPool(normalizeSelectablePool(pokemons));
            } catch (caught) {
                if (!cancelled) {
                    setError(
                        formatCaughtError(
                            caught as ErrorLike,
                            "Erro ao carregar Pokémon."
                        )
                    );
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        void loadPool();

        return () => {
            cancelled = true;
            stopBattleEngine();
        };
    }, [stopBattleEngine]);

    function handleBackToOnlineRoom() {
        setError("");
        setIsManualSwitchModalOpen(false);
        setOnlineBattleSetup(IDLE_ONLINE_SETUP);
        setOnlineBattleRequest(EMPTY_BATTLE_REQUEST);
        stopBattleEngine();
        setMode("setup");
    }

    function handleBackFromBattle() {
        setError("");
        setIsManualSwitchModalOpen(false);
        const activeSetup = hasOnlineBattleSetup(onlineBattleSetup);
        const rawRoom = onlineRoomRef.current as unknown as OnlineRoomSession;

        if (activeSetup && isActiveRoomSession(rawRoom) && rawRoom.role === "owner") {
            const nextRoom = clearRoomReadiness(rawRoom);
            updateOnlineRoom(nextRoom as unknown as never);
            void nextRoom.connection
                .send("battle-finished")
                .then(() => sendRoomState(nextRoom as unknown as never))
                .catch((caught) =>
                    setOnlineRoomError(
                        formatCaughtError(
                            caught as ErrorLike,
                            "Não foi possível voltar à sala."
                        )
                    )
                );
        }

        if (activeSetup) {
            setOnlineBattleSetup(IDLE_ONLINE_SETUP);
            setOnlineBattleRequest(EMPTY_BATTLE_REQUEST);
        }
        stopBattleEngine();

        if (hasTowerBattle(towerBattle)) {
            setTowerBattle(EMPTY_TOWER_BATTLE);
            setMode("tower");
            return;
        }
        setMode("setup");
    }

    if (error.trim().length > 0) {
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

    const session = onlineRoom as unknown as OnlineRoomSession;
    const isConnectedSession = isActiveRoomSession(session);

    if (mode === "onlineBattle" && onlineBattleSetup.active && hasOnlineBattleSetup(onlineBattleSetup)) {
        const isGuest = isConnectedSession && session.role === "guest";
        const resolvedPlayerName = resolveNullableText(
            isConnectedSession ? session.playerName : "",
            "Player 1"
        );
        const opponentLabel =
            isConnectedSession && session.opponent.connected
                ? session.opponent.name
                : "";
        const resolvedOpponentName = resolveNullableText(opponentLabel, "Player 2");

        return (
            <OnlineBattleView
                role={isGuest ? "guest" : "host"}
                battleState={onlineBattleState as never}
                request={onlineBattleRequest as never}
                ownerParty={onlineBattleSetup.ownerParty}
                guestParty={onlineBattleSetup.guestParty}
                ownParty={
                    isGuest
                        ? onlineBattleSetup.guestParty
                        : onlineBattleSetup.ownerParty
                }
                ruleset={onlineBattleSetup.ruleset}
                playerName={resolvedPlayerName}
                opponentName={resolvedOpponentName}
                canvasContainerRef={onlineBattleCanvasContainerRef}
                onSubmitChoice={async (choice) => {
                    const currentRoom = onlineRoomRef.current as unknown as OnlineRoomSession;
                    if (!isActiveRoomSession(currentRoom) || currentRoom.role !== "guest") {
                        throw new Error("A conexão com a sala foi encerrada.");
                    }
                    await currentRoom.connection.send("opponent-choice", { choice, rqid: onlineBattleRequest.rqid });
                }}
                onReturnToRoom={handleBackToOnlineRoom}
                onLeave={() => void leaveOnlineRoom()}
            />
        );
    }

    if (mode === "battle") {
        return (
            <BattleArenaStage
                canvasRef={canvasRef}
                sceneStateRef={roomSceneStateRef}
                hud={hud}
                playerTeam={teamState.playerTeam}
                towerBattle={towerBattle}
                isOnlineHostBattle={hasOnlineBattleSetup(onlineBattleSetup)}
                onlineRoomError={resolveNullableText(onlineRoomError, "")}
                startingBattle={startingBattle}
                isManualSwitchModalOpen={isManualSwitchModalOpen}
                setIsManualSwitchModalOpen={setIsManualSwitchModalOpen}
                onBack={handleBackFromBattle}
                onLeaveRoom={() => void leaveOnlineRoom()}
            />
        );
    }

    const activeFormat = isConnectedSession
        ? session.settings.format
        : battleRuleset.format;
    const hasTeams =
        teamState.playerTeam.length > 0 || teamState.enemyTeam.length > 0;
    const resolvedLevel = battleRuleset.level > 0 ? battleRuleset.level : 50;
    const ownerTeamCount = isConnectedSession
        ? getReadyTeam(session.ownerState).length
        : 0;
    const guestTeamCount = isConnectedSession
        ? getReadyTeam(session.guestState).length
        : 0;
    const canStartOnline =
        isConnectedSession &&
        session.role === "owner" &&
        session.opponent.connected &&
        session.ownerState.ready &&
        session.guestState.ready &&
        ownerTeamCount > 0 &&
        guestTeamCount > 0 &&
        !roomBusy;

    const opponentPanelName =
        isConnectedSession && session.opponent.connected
            ? session.opponent.name
            : "";

    const generationOptionsNodes: React.ReactNode[] = [];
    for (let i = 0; i < GENERATION_OPTIONS.length; i += 1) {
        const gen = GENERATION_OPTIONS[i];
        generationOptionsNodes.push(
            <option key={gen} value={gen}>
                Geração {gen}
            </option>
        );
    }

    return (
        <div className="game-setup mx-auto w-full max-w-7xl space-y-4 text-slate-100">
            <header className="setup-header rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6">
                <p className="text-xs font-bold tracking-widest text-sky-400 uppercase">PokéArena / Battle simulator</p>
                <h1 className="mt-2 text-2xl font-black tracking-tight text-white sm:text-3xl">Prepare sua batalha</h1>
                <p className="mt-1 text-sm text-slate-400">Monte sua equipe e desafie um adversário.</p>
                <div className="setup-modes mt-5 grid gap-3 sm:grid-cols-2">
                    <button type="button" disabled={isConnectedSession || roomBusy} aria-pressed={!showOnlineLobby && !isConnectedSession} onClick={() => setShowOnlineLobby(false)} className={`rounded-xl border p-4 text-left transition disabled:opacity-50 ${!showOnlineLobby && !isConnectedSession ? "border-sky-400 bg-sky-950/50" : "border-slate-700 bg-slate-950/50 hover:border-sky-400"}`}>
                        <span className="block font-bold text-sky-300">Batalha local</span>
                        <span className="mt-1 block text-xs text-slate-400">Enfrente o computador</span>
                    </button>
                    <button type="button" aria-pressed={showOnlineLobby || isConnectedSession} onClick={() => setShowOnlineLobby(true)} className={`rounded-xl border p-4 text-left transition ${showOnlineLobby || isConnectedSession ? "border-violet-400 bg-violet-950/40" : "border-slate-700 bg-slate-950/50 hover:border-violet-400"}`}>
                        <span className="block font-bold text-violet-300">Batalha online</span>
                        <span className="mt-1 block text-xs text-slate-400">Desafie seus amigos</span>
                    </button>
                </div>
            </header>
            <div className="setup-rules flex flex-wrap items-end gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-300">
                    Geração
                    <select
                        value={battleRuleset.generation}
                        disabled={isConnectedSession || hasTeams}
                        onChange={(e) => {
                            const generation = Number(e.target.value);
                            setBattleRuleset((cur) => ({
                                ...cur,
                                generation,
                                format: generation < 3 ? "singles" : cur.format,
                            }));
                        }}
                        className="rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                    >
                        {generationOptionsNodes}
                    </select>
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-300">
                    Formato
                    <select
                        value={battleRuleset.format}
                        disabled={isConnectedSession}
                        onChange={(e) =>
                            setBattleRuleset((cur) => ({
                                ...cur,
                                format:
                                    e.target.value === "doubles" ? "doubles" : "singles",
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
                        value={resolvedLevel}
                        disabled={isConnectedSession}
                        onChange={(e) => {
                            const parsed = Number(e.target.value);
                            const nextLevel =
                                !Number.isNaN(parsed) && parsed > 0
                                    ? Math.max(1, Math.min(100, parsed))
                                    : 50;
                            setBattleRuleset((cur) => ({
                                ...cur,
                                level: nextLevel,
                            }));
                        }}
                        className="w-24 rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                    />
                </label>

                <span className="pb-2 text-xs text-slate-500">
                    {isConnectedSession
                        ? "O anfitrião define o formato da sala; as regras ficam travadas durante a preparação."
                        : hasTeams
                          ? "Limpe as equipes para trocar de geração."
                          : "Golpes, espécies e regras limitados pela geração."}
                </span>
            </div>

            <div hidden={!showOnlineLobby && !isConnectedSession && !roomBusy}>
            <OnlineRoomPanel
                roomCode={
                    isConnectedSession ? resolveNullableText(session.code, "") : ""
                }
                role={isConnectedSession ? session.role : "owner"}
                playerName={resolveNullableText(
                    isConnectedSession ? session.playerName : "",
                    "Jogador"
                )}
                opponentName={resolveNullableText(opponentPanelName, "")}
                opponentConnected={
                    isConnectedSession ? session.opponent.connected : false
                }
                ownReady={Boolean(ownRoomReady)}
                opponentReady={Boolean(opponentRoomReady)}
                settings={isConnectedSession ? session.settings : battleRuleset}
                busy={roomBusy}
                canStart={canStartOnline}
                error={resolveNullableText(onlineRoomError, "")}
                onCreate={(name) => void connectToRoom(createRoomCode(), "owner", name)}
                onJoin={(code, name) => void connectToRoom(code, "guest", name)}
                onLeave={() => void leaveOnlineRoom()}
                onSettingsChange={handleRoomSettingsChange}
                onStart={() => void startOnlineBattle()}
            />
            </div>

            <TeamBuilderPanel
                pool={teamState.availablePool}
                generation={battleRuleset.generation}
                minimumTeamSize={activeFormat === "doubles" ? 2 : 1}
                playerTeam={teamState.playerTeam}
                enemyTeam={teamState.enemyTeam}
                playerMovesBySlot={teamState.playerMovesBySlot}
                enemyMovesBySlot={teamState.enemyMovesBySlot}
                maxSlots={MAX_TEAM_SIZE}
                onlineMode={isConnectedSession}
                onlineReady={Boolean(ownRoomReady)}
                startingBattle={startingBattle || roomBusy}
                onAddPokemon={teamState.addPokemon}
                onRemovePokemon={teamState.removePokemon}
                onUpdateMoves={teamState.updateMoves}
                onRandomizeOne={teamState.randomizeOne}
                onClearTeam={teamState.clearTeam}
                onStartBattle={() => {
                    if (isConnectedSession) {
                        void toggleOnlineReady();
                        return;
                    }
                    setOnlineBattleSetup(IDLE_ONLINE_SETUP);
                    setTowerBattle(EMPTY_TOWER_BATTLE);
                    setMode("battle");
                }}
            />
        </div>
    );
}