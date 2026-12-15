"use client";

import { useEffect, useRef, useState } from "react";
import { loadPokemonPool } from "@/game/pokemon/objectPokemon";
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
} from "./game-canvas/useBattleEngineLifecycle";
import { useTeamBuilderState } from "./game-canvas/useTeamBuilderState";
import { BattleArenaStage } from "./game-canvas/BattleArenaStage";
import {
    isActiveRoomSession,
    type OnlineBattleSetupState,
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
    onVictory: () => {},
};

const IDLE_ONLINE_SETUP: OnlineBattleSetupState = {
    active: false,
};

function hasTowerBattle(override: TowerBattleOverride): boolean {
    return (
        override.title.trim().length > 0 ||
        override.enemyParty.length > 0 ||
        override.playerParty.length > 0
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

function normalizeSelectablePool(
    rawItems: Awaited<ReturnType<typeof loadPokemonPool>>["pokemon"]
): SelectablePokemon[] {
    const normalized: SelectablePokemon[] = [];
    for (let i = 0; i < rawItems.length; i += 1) {
        const item = rawItems[i];
        const rawId =
            typeof item.id === "number" || typeof item.id === "string"
                ? String(item.id).trim()
                : "";
        const resolvedId = rawId.length > 0 ? rawId : String(i + 1);
        normalized.push({
            id: resolvedId,
            name: item.name,
            species: item.name,
            types: item.types,
            moves: item.moves,
            spriteUrl: item.sprites.front_default ?? "",
            sprites: item.sprites,
            getSprites: () => item.getSprites(),
            stats: item.stats,
        });
    }
    return normalized;
}

export function GameCanvas() {
    const canvasRef = useRef<HTMLCanvasElement>(null!);
    const invalidateOnlineRoomReadyRef = useRef<(target: "player" | "enemy") => void>(
        () => {}
    );

    const [mode, setMode] = useState<"setup" | "tower" | "battle" | "onlineBattle">("setup");
    const [towerBattle, setTowerBattle] =
        useState<TowerBattleOverride>(EMPTY_TOWER_BATTLE);
    const [pool, setPool] = useState<SelectablePokemon[]>([]);
    const [battleRuleset, setBattleRuleset] = useState<BattleRuleset>(DEFAULT_RULESET);

    const [showOnlineLobby, setShowOnlineLobby] = useState(false);
    const [unavailable, setUnavailable] = useState(0);
    const [poolAttempt, setPoolAttempt] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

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
        onlineBattleSetup,
        setOnlineBattleSetup,
        onlineBattleRequest,
        battle,
        submitOnlineChoice,
        returnToRoom,
        ownRoomReady,
        opponentRoomReady,
        connectToRoom,
        leaveOnlineRoom,
        toggleOnlineReady,
        startOnlineBattle,
        invalidateOnlineRoomReady,
        handleRoomSettingsChange,
    } = useOnlineRoomSession({
        setMode,
        battleRuleset,
        setBattleRuleset,
        playerTeam: teamState.playerTeam,
        playerMovesBySlot: teamState.playerMovesBySlot,
        setEnemyTeam: teamState.setEnemyTeam,
        setEnemyMovesBySlot: teamState.setEnemyMovesBySlot,
    });

    useEffect(() => {
        invalidateOnlineRoomReadyRef.current = invalidateOnlineRoomReady;
    }, [invalidateOnlineRoomReady]);

    const { hud, startingBattle, stopBattleEngine } = useBattleEngineLifecycle({
        canvasRef,
        roomSceneStateRef,
        mode,
        setMode,
        towerBattle,
        setTowerBattle,
        onlineBattleSetup,
        battle,
        returnToRoom,
        onlineRoomRef,
        setOnlineRoomError,
        setError,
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
                const { pokemon: pokemons, unavailable } = await loadPokemonPool();
                if (cancelled) return;
                if (pokemons.length < 2) {
                    throw new Error("Não foi possível obter Pokémon suficientes.");
                }
                setUnavailable(unavailable);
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
        };
    }, [poolAttempt]);

    function handleBackFromBattle() {
        setError("");
        if (onlineBattleSetup.active) {
            void returnToRoom();
            return;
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
                    onClick={pool.length ? handleBackFromBattle : () => setPoolAttempt(value => value + 1)}
                    className="shrink-0 rounded border border-red-300/40 px-3 py-1.5 font-semibold text-red-100 transition hover:bg-red-900/50"
                >
                    {pool.length ? "Voltar" : "Tentar novamente"}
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

    const session = onlineRoom;
    const isConnectedSession = isActiveRoomSession(session);

    const roomActions = isConnectedSession && onlineBattleSetup.active
        ? { onLeave: () => void leaveOnlineRoom(), error: resolveNullableText(onlineRoomError, "") }
        : undefined;

    if (mode === "onlineBattle" && onlineBattleSetup.active && isConnectedSession && roomActions) {
        return (
            <OnlineBattleView
                key={onlineBattleSetup.battleId}
                battleState={onlineBattleState}
                request={onlineBattleRequest}
                ownerParty={onlineBattleSetup.ownerParty}
                guestParty={onlineBattleSetup.guestParty}
                ruleset={onlineBattleSetup.ruleset}
                playerName={resolveNullableText(session.playerName, "Convidado")}
                opponentName={resolveNullableText(session.ownerName, "Anfitrião")}
                onSubmitChoice={submitOnlineChoice}
                onReturnToRoom={handleBackFromBattle}
                room={roomActions}
            />
        );
    }

    if (mode === "battle") {
        return (
            <BattleArenaStage
                canvasRef={canvasRef}
                hud={hud}
                towerTitle={towerBattle.title}
                room={roomActions}
                loading={startingBattle}
                onBack={handleBackFromBattle}
            />
        );
    }

    const activeFormat = isConnectedSession
        ? session.settings.format
        : battleRuleset.format;
    const hasTeams =
        teamState.playerTeam.length > 0 || teamState.enemyTeam.length > 0;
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
            {unavailable > 0 && (
                <p role="status" className="text-sm text-amber-200">
                    Pokémon indisponíveis no momento: {unavailable}.{" "}
                    <button type="button" className="underline" onClick={() => setPoolAttempt(value => value + 1)}>
                        Tentar carregar novamente
                    </button>
                </p>
            )}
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
                ownReady={ownRoomReady(session)}
                opponentReady={opponentRoomReady(session)}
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
                rulesControls={<div className="setup-rules flex flex-wrap items-end gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                {/* <label className="flex flex-col gap-1 text-xs font-semibold text-slate-300">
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
                </label> */}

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

                {/* <label className="flex flex-col gap-1 text-xs font-semibold text-slate-300">
                    Nível
                    <input
                        type="number"
                        min={1}
                        max={100}
                        value={battleRuleset.level}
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
                </label> */}

                <span className="pb-2 text-xs text-slate-500">
                    {isConnectedSession
                        ? "O anfitrião define o formato da sala; as regras ficam travadas durante a preparação."
                        : hasTeams
                          ? "Limpe as equipes para trocar de geração."
                          : "Golpes, espécies e regras limitados pela geração."}
                </span>
            </div>}
                onToggleOnlineLobby={() => setShowOnlineLobby(v => !v)}
                onlineLobbyOpen={showOnlineLobby || isConnectedSession}
                pool={teamState.availablePool}
                generation={battleRuleset.generation}
                minimumTeamSize={activeFormat === "doubles" ? 2 : 1}
                playerTeam={teamState.playerTeam}
                enemyTeam={teamState.enemyTeam}
                playerMovesBySlot={teamState.playerMovesBySlot}
                enemyMovesBySlot={teamState.enemyMovesBySlot}
                maxSlots={MAX_TEAM_SIZE}
                onlineMode={isConnectedSession}
                onlineReady={ownRoomReady(session)}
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