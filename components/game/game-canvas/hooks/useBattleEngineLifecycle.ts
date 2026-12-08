import type { SimulatorRequest as RemoteSimulatorRequest } from "@/game/battle/pokemonShowdownSimulator";
import {
    useCallback,
    useEffect,
    useRef,
    useState,
    type Dispatch,
    type RefObject,
    type SetStateAction,
} from "react";
import type { SceneState } from "./useOnlineRoomSession";
import { Engine } from "@/game/engine/core/Engine";
import type { BattleRuleset } from "@/game/battle/pokemonShowdownSimulator";
import { BattleScene } from "@/game/scenes/BattleScene";
import { INITIAL_HUD, mergeHudState, type HudState } from "../../battle-hud/types";
import type { PokemonMoveOption } from "../../team-builder/PokemonActionModal";
import type { SelectablePokemon } from "../../team-builder/PartySlotsPreview";
import type { TowerBattleOverride } from "../gameCanvasHelpers";
import {
    isActiveRoomSession,
    type ActiveOnlineRoomSession,
    type BattlePayloadEntry,
    type OnlineBattleSetup,
    type OnlineBattleSetupState,
    type OnlineRoomSession,
    type ParticipantReadiness,
} from "../onlineRoomValidation";
import { resolveBattleParties } from "../battleCombatantResolver";
import { evaluateTowerOutcome } from "../towerBattleOutcome";
import { BattleStateEventPayload } from "@/game/scenes/battle-scene/BattleSceneCore";

export type BattleEngineMode = "setup" | "tower" | "battle" | "onlineBattle";
export type BattleRequestPayload = Record<string, string | number | boolean>;

const DEFAULT_RULESET: BattleRuleset = {
    generation: 9,
    format: "singles",
    level: 50,
};

const EMPTY_TOWER_BATTLE: TowerBattleOverride = {
    playerId: "p1",
    playerParty: [],
    enemyParty: [],
    onVictory: () => {},
    title: "",
};

const EMPTY_ONLINE_SETUP: OnlineBattleSetup = {
    ownerParty: [],
    guestParty: [],
    ruleset: DEFAULT_RULESET,
};

const IDLE_ONLINE_SETUP: OnlineBattleSetupState = {
    active: false,
};

const EMPTY_PAYLOAD: BattlePayloadEntry = {
    phase: "",
    statusMessage: "",
    playerHp: 0,
    enemyHp: 0,
    winnerSide: "",
};

interface UseBattleEngineLifecycleParams {
    canvasRef: RefObject<HTMLCanvasElement>;
    roomSceneStateRef: RefObject<SceneState>;
    mode: BattleEngineMode;
    setMode: Dispatch<SetStateAction<BattleEngineMode>>;
    towerBattle: TowerBattleOverride;
    setTowerBattle: Dispatch<SetStateAction<TowerBattleOverride>>;
    onlineBattleSetup: OnlineBattleSetupState;
    setOnlineBattleSetup: Dispatch<SetStateAction<OnlineBattleSetupState>>;
    setOnlineBattleRequest: Dispatch<SetStateAction<RemoteSimulatorRequest>>;
    onlineRoomRef: RefObject<OnlineRoomSession>;
    updateOnlineRoom: (
        updater:
            | OnlineRoomSession
            | ((current: OnlineRoomSession) => OnlineRoomSession)
    ) => OnlineRoomSession;
    sendRoomState: (room: OnlineRoomSession) => Promise<void>;
    setOnlineRoomError: Dispatch<SetStateAction<string>>;
    setError: Dispatch<SetStateAction<string>>;
    setIsManualSwitchModalOpen: Dispatch<SetStateAction<boolean>>;
    playerTeam: SelectablePokemon[];
    enemyTeam: SelectablePokemon[];
    playerMovesBySlot: PokemonMoveOption[][];
    enemyMovesBySlot: PokemonMoveOption[][];
    battleRuleset: BattleRuleset;
}

function isBrowserDomAvailable(): boolean {
    return typeof document === "object" && typeof document.createElement === "function";
}

function hasTowerBattle(towerBattle: TowerBattleOverride): boolean {
    return (
        towerBattle.playerParty.length > 0 ||
        towerBattle.enemyParty.length > 0 ||
        towerBattle.title.trim().length > 0
    );
}

function toConcreteOnlineSetup(setupState: OnlineBattleSetupState): OnlineBattleSetup {
    if (!setupState.active) return EMPTY_ONLINE_SETUP;
    return {
        ownerParty: setupState.ownerParty,
        guestParty: setupState.guestParty,
        ruleset: setupState.ruleset,
    };
}

function formatErrorMessage(rawErr: unknown, fallbackMessage: string): string {
    if (typeof rawErr === "object" && rawErr !== null && "message" in rawErr) {
        const record = rawErr as { message: unknown };
        if (typeof record.message === "string" && record.message.trim().length > 0) {
            return record.message.trim();
        }
    }
    return fallbackMessage;
}

function normalizeBattlePayload(rawPayload: BattleStateEventPayload): BattlePayloadEntry {
    const phase = typeof rawPayload.phase === "string" ? rawPayload.phase : "";
    const statusMessage =
        typeof rawPayload.message === "string" ? rawPayload.message : "";
    const playerHp =
        typeof rawPayload.playerHp === "number" && Number.isFinite(rawPayload.playerHp)
            ? rawPayload.playerHp
            : 0;
    const enemyHp =
        typeof rawPayload.enemyHp === "number" && Number.isFinite(rawPayload.enemyHp)
            ? rawPayload.enemyHp
            : 0;
    const winnerSide =
        typeof rawPayload.winnerSide === "string" ? rawPayload.winnerSide : "";

    return {
        phase,
        statusMessage,
        playerHp,
        enemyHp,
        winnerSide,
    };
}

function createCanvasElement(): HTMLCanvasElement {
    return document.createElement("canvas");
}

function hasEngineLifecycleMethods(engine: Engine): boolean {
    return (
        typeof engine.start === "function" && typeof engine.stop === "function"
    );
}

function hasSceneDestroyMethod(scene: BattleScene): boolean {
    return typeof scene.destroy === "function";
}

function resetRoomReadinessOnError(room: ActiveOnlineRoomSession): ActiveOnlineRoomSession {
    const cleared: ParticipantReadiness = { ready: false };
    return {
        ...room,
        ownerState: cleared,
        guestState: cleared,
    };
}

export function useBattleEngineLifecycle({
    canvasRef,
    roomSceneStateRef,
    mode,
    setMode,
    towerBattle,
    setTowerBattle,
    onlineBattleSetup,
    setOnlineBattleSetup,
    setOnlineBattleRequest,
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
}: UseBattleEngineLifecycleParams) {
    const sceneRef = useRef<BattleScene>(
        isBrowserDomAvailable()
            ? new BattleScene(new Engine(createCanvasElement()), [], [], {
                  ruleset: battleRuleset,
                  remoteOpponent: false,
                  playerName: "Jogador",
                  enemyName: "Convidado",
              })
            : (undefined as unknown as BattleScene)
    );
    const engineRef = useRef<Engine>(
        isBrowserDomAvailable()
            ? new Engine(createCanvasElement())
            : (undefined as unknown as Engine)
    );
    const hasActiveEngineRef = useRef(false);
    const hasSceneRef = useRef(isBrowserDomAvailable());
    const hasEngineRef = useRef(isBrowserDomAvailable());
    const towerVictoryHandledRef = useRef(false);
    const lastSyncKeyRef = useRef("");
    const [startingBattle, setStartingBattle] = useState(false);
    const [hud, setHud] = useState<HudState>(INITIAL_HUD);

    const latestConfigRef = useRef({
        playerTeam,
        enemyTeam,
        playerMovesBySlot,
        enemyMovesBySlot,
        battleRuleset,
    });
    latestConfigRef.current = {
        playerTeam,
        enemyTeam,
        playerMovesBySlot,
        enemyMovesBySlot,
        battleRuleset,
    };

    const actionsRef = useRef({
        setMode,
        setTowerBattle,
        setOnlineBattleSetup,
        setOnlineBattleRequest,
        updateOnlineRoom,
        sendRoomState,
        setOnlineRoomError,
        setError,
        setIsManualSwitchModalOpen,
    });
    actionsRef.current = {
        setMode,
        setTowerBattle,
        setOnlineBattleSetup,
        setOnlineBattleRequest,
        updateOnlineRoom,
        sendRoomState,
        setOnlineRoomError,
        setError,
        setIsManualSwitchModalOpen,
    };

    const stopBattleEngine = useCallback((): void => {
        if (!hasActiveEngineRef.current) return;
        hasActiveEngineRef.current = false;
        if (hasSceneRef.current && hasSceneDestroyMethod(sceneRef.current)) {
            sceneRef.current.destroy();
        }
        if (hasEngineRef.current && hasEngineLifecycleMethods(engineRef.current)) {
            engineRef.current.stop();
        }
    }, []);

    useEffect(() => {
        if (!isBrowserDomAvailable()) return;
        if (!hasSceneRef.current) {
            sceneRef.current = new BattleScene(new Engine(createCanvasElement()), [], [], {
                ruleset: battleRuleset,
                remoteOpponent: false,
                playerName: "Jogador",
                enemyName: "Convidado",
            });
            hasSceneRef.current = true;
        }
        if (!hasEngineRef.current) {
            engineRef.current = new Engine(createCanvasElement());
            hasEngineRef.current = true;
        }
    }, [battleRuleset]);

    useEffect(() => {
        if (mode !== "battle") return;
        if (!isBrowserDomAvailable()) return;

        let cancelled = false;

        async function startBattleEngine() {
            const canvas = canvasRef.current;
            const actions = actionsRef.current;

            try {
                setStartingBattle(true);
                actions.setError("");
                setHud(INITIAL_HUD);
                actions.setIsManualSwitchModalOpen(false);
                towerVictoryHandledRef.current = false;
                lastSyncKeyRef.current = "";

                const cfg = latestConfigRef.current;
                const activeTower = hasTowerBattle(towerBattle)
                    ? towerBattle
                    : EMPTY_TOWER_BATTLE;
                const concreteOnlineSetup = toConcreteOnlineSetup(onlineBattleSetup);

                const resolved = await resolveBattleParties({
                    onlineBattleSetup: concreteOnlineSetup,
                    towerBattle: activeTower,
                    playerTeam: cfg.playerTeam,
                    enemyTeam: cfg.enemyTeam,
                    playerMovesBySlot: cfg.playerMovesBySlot,
                    enemyMovesBySlot: cfg.enemyMovesBySlot,
                    fallbackRuleset: cfg.battleRuleset,
                });
                if (cancelled) return;

                stopBattleEngine();
                const engine = new Engine(canvas);
                engineRef.current = engine;
                hasEngineRef.current = true;

                const isOnline = onlineBattleSetup.active;
                const roomSession = onlineRoomRef.current;
                const activeRoom = isActiveRoomSession(roomSession);
                const playerName =
                    isOnline && activeRoom && roomSession.playerName.trim().length > 0
                        ? roomSession.playerName
                        : "Jogador";
                const opponentName =
                    isOnline && activeRoom && roomSession.opponent.connected
                        ? roomSession.opponent.name.trim()
                        : "";
                const enemyName =
                    isOnline && opponentName.length > 0
                        ? opponentName
                        : "Convidado";

                const scene = new BattleScene(
                    engine,
                    resolved.playerParty,
                    resolved.enemyParty,
                    {
                        ruleset: resolved.ruleset,
                        remoteOpponent: isOnline,
                        playerName,
                        enemyName,
                    }
                );
                sceneRef.current = scene;
                roomSceneStateRef.current = { active: true, scene };
                hasSceneRef.current = true;
                hasActiveEngineRef.current = true;

                engine.events.on("battle:state", (rawPayload: BattleStateEventPayload) => {
                    if (cancelled) return;
                    const safePayload =
                        typeof rawPayload === "object" && rawPayload !== null
                            ? normalizeBattlePayload(rawPayload)
                            : EMPTY_PAYLOAD;

                    setHud((prev: HudState) => {
                        const next = mergeHudState(prev, rawPayload);
                        return Object.is(prev, next) ? prev : next;
                    });

                    const room = onlineRoomRef.current;
                    if (!isOnline || !isActiveRoomSession(room) || room.role !== "owner") {
                        return;
                    }

                    const outbound = { ...rawPayload, statusMessage: safePayload.statusMessage };
                    const syncKey = JSON.stringify(outbound);
                    if (
                        syncKey === lastSyncKeyRef.current &&
                        safePayload.phase !== "finished"
                    ) {
                        return;
                    }
                    lastSyncKeyRef.current = syncKey;


                    void room.connection
                        .send("battle-state", outbound)
                        .catch((err) =>
                            actionsRef.current.setOnlineRoomError(
                                formatErrorMessage(
                                    err,
                                    "Não foi possível sincronizar a batalha."
                                )
                            )
                        );
                });

                engine.events.on(
                    "battle:remote-request",
                    (payload: RemoteSimulatorRequest) => {
                        const room = onlineRoomRef.current;
                        if (!isOnline || !isActiveRoomSession(room) || room.role !== "owner") {
                            return;
                        }
                        void room.connection
                            .send("opponent-request", payload)
                            .catch((err) =>
                                actionsRef.current.setOnlineRoomError(
                                    formatErrorMessage(
                                        err,
                                        "Não foi possível enviar a ação ao convidado."
                                    )
                                )
                            );
                    }
                );

                engine.events.on("battle:manual-switch-request", () => {
                    if (!cancelled) {
                        actionsRef.current.setIsManualSwitchModalOpen(true);
                    }
                });

                await engine.setScene(scene);
                if (cancelled) return;

                engine.start();
                setStartingBattle(false);
            } catch (err) {
                if (cancelled) return;
                const message = formatErrorMessage(err, "Erro ao iniciar a batalha.");

                if (onlineBattleSetup.active) {
                    actions.setOnlineRoomError(message);
                    const room = onlineRoomRef.current;
                    if (isActiveRoomSession(room) && room.role === "owner") {
                        const nextRoom = resetRoomReadinessOnError(room);
                        actions.updateOnlineRoom(nextRoom);
                        void room.connection
                            .send("battle-finished")
                            .then(() => actionsRef.current.sendRoomState(nextRoom))
                            .catch((notifyErr) =>
                                actionsRef.current.setOnlineRoomError(
                                    formatErrorMessage(
                                        notifyErr,
                                        `${message} Falha ao notificar estado da sala.`
                                    )
                                )
                            );
                    }
                    actions.setOnlineBattleSetup(IDLE_ONLINE_SETUP);
                    actions.setOnlineBattleRequest({ phase: "", prompt: "", availableActions: [], active: [], forceSwitch: [], teamPreview: false, rqid: 0, side: { pokemon: [] } });
                    actions.setMode("setup");
                } else {
                    actions.setError(message);
                }
                setStartingBattle(false);
            }
        }

        void startBattleEngine();

        return () => {
            cancelled = true;
            roomSceneStateRef.current = { active: false };
            stopBattleEngine();
        };
    }, [
        mode,
        towerBattle,
        onlineBattleSetup,
        canvasRef,
        roomSceneStateRef,
        onlineRoomRef,
        stopBattleEngine,
    ]);

    useEffect(() => {
        if (
            mode !== "battle" ||
            !hasTowerBattle(towerBattle) ||
            towerVictoryHandledRef.current
        ) {
            return;
        }

        const outcome = evaluateTowerOutcome(hud);
        if (!outcome.finished) return;

        towerVictoryHandledRef.current = true;
        const onWin = towerBattle.onVictory;
        const partySnapshot = towerBattle.playerParty;

        actionsRef.current.setTowerBattle(EMPTY_TOWER_BATTLE);
        stopBattleEngine();
        actionsRef.current.setMode("tower");
        onWin(partySnapshot, outcome.playerWon);
    }, [mode, hud, towerBattle, stopBattleEngine]);

    return {
        canvasRef,
        sceneRef,
        engineRef,
        hud,
        startingBattle,
        stopBattleEngine,
    };
}