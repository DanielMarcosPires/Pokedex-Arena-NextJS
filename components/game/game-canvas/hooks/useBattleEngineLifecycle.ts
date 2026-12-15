import type { BattleSession } from "@/game/online/protocol/battleSession";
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
    type OnlineBattleSetup,
    type OnlineBattleSetupState,
    type OnlineRoomSession,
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

interface UseBattleEngineLifecycleParams {
    canvasRef: RefObject<HTMLCanvasElement>;
    roomSceneStateRef: RefObject<SceneState>;
    mode: BattleEngineMode;
    setMode: Dispatch<SetStateAction<BattleEngineMode>>;
    towerBattle: TowerBattleOverride;
    setTowerBattle: Dispatch<SetStateAction<TowerBattleOverride>>;
    onlineBattleSetup: OnlineBattleSetupState;
    battle: BattleSession;
    returnToRoom: (aborted?: boolean) => Promise<void>;
    onlineRoomRef: RefObject<OnlineRoomSession>;
    setOnlineRoomError: Dispatch<SetStateAction<string>>;
    setError: Dispatch<SetStateAction<string>>;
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

export function useBattleEngineLifecycle({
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
    playerTeam,
    enemyTeam,
    playerMovesBySlot,
    enemyMovesBySlot,
    battleRuleset,
}: UseBattleEngineLifecycleParams) {
    const engineRef = useRef<Engine | null>(null);
    const towerVictoryHandledRef = useRef(false);
    const lastSyncKeyRef = useRef("");
    const [startingBattle, setStartingBattle] = useState(false);
    const [hud, setHud] = useState<HudState>(INITIAL_HUD);

    const config = { playerTeam, enemyTeam, playerMovesBySlot, enemyMovesBySlot, battleRuleset };
    const latestConfigRef = useRef(config);
    const actions = { setMode, setTowerBattle, returnToRoom, setOnlineRoomError, setError };
    const actionsRef = useRef(actions);
    useEffect(() => {
        latestConfigRef.current = config;
        actionsRef.current = actions;
    });

    const stopBattleEngine = useCallback(() => {
        engineRef.current?.stop();
        engineRef.current = null;
    }, []);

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
                roomSceneStateRef.current = { active: true, scene };
                const battleId = onlineBattleSetup.active ? onlineBattleSetup.battleId : 0;
                let sequence = 0;
                let state: BattleStateEventPayload | undefined;

                engine.events.on("battle:state", (payload: BattleStateEventPayload) => {
                    if (cancelled) return;
                    setHud(prev => mergeHudState(prev, payload));

                    const room = onlineRoomRef.current;
                    if (state?.phase === "finished" || !battle.matches(battleId) || battle.closing ||
                        !isActiveRoomSession(room) || room.role !== "owner") return;
                    const syncKey = JSON.stringify(payload);
                    if (syncKey === lastSyncKeyRef.current) return;
                    lastSyncKeyRef.current = syncKey;
                    state = payload;
                    sequence++;
                    const sent = state.phase === "finished"
                        ? battle.deliver(room.connection, "battle-result", { state }, sequence)
                        : room.connection.send("battle-state", { battleId, sequence, state });
                    void sent
                        .catch(err => {
                            if (!cancelled) actions.setOnlineRoomError(
                                formatErrorMessage(err, "Não foi possível sincronizar a batalha.")
                            );
                        });
                });

                engine.events.on("battle:remote-request", (request: RemoteSimulatorRequest) => {
                    const room = onlineRoomRef.current;
                    if (cancelled || state?.phase === "finished" || !battle.matches(battleId) || battle.closing ||
                        !isActiveRoomSession(room) || room.role !== "owner") return;
                    // Include the current field positions in case a HUD update was lost.
                    void battle.deliver(room.connection, "opponent-request",
                        { request, state, sequence }, request.rqid).catch(err => {
                        if (cancelled || !battle.matches(battleId)) return;
                        actions.setOnlineRoomError(formatErrorMessage(err, "O convidado não respondeu."));
                    });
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
                    await actions.returnToRoom(true);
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
        battle,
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
        engineRef,
        hud,
        startingBattle,
        stopBattleEngine,
    };
}