import { useEffect, useRef, useState, type Dispatch, type MutableRefObject, type RefObject, type SetStateAction } from "react";
import { Engine } from "@/game/engine/core/Engine";
import { toBattleCombatant } from "@/game/battle/BattleAdapter";
import type { BattleCombatant } from "@/game/battle/BattleStats";
import type { BattleRuleset } from "@/game/battle/pokemonShowdownSimulator";
import { INITIAL_HUD, mergeHudState, type HudState } from "../battle-hud/types";
import type { PokemonMoveOption } from "../team-builder/PokemonActionModal";
import type { SelectablePokemon } from "../team-builder/PartySlotsPreview";
import { BattleScene } from "@/game/scenes/BattleScene";
import {
    applyChosenMovesToCombatant,
    areAllFainted,
    type TowerBattleOverride,
} from "./gameCanvasHelpers";
import type { OnlineBattleSetup, OnlineRoomSession } from "./onlineRoomValidation";

interface UseBattleEngineLifecycleParams {
    canvasRef: RefObject<HTMLCanvasElement | null>;
    mode: "setup" | "tower" | "battle" | "onlineBattle";
    setMode: Dispatch<SetStateAction<"setup" | "tower" | "battle" | "onlineBattle">>;
    towerBattle: TowerBattleOverride | null;
    setTowerBattle: Dispatch<SetStateAction<TowerBattleOverride | null>>;
    onlineBattleSetup: OnlineBattleSetup | null;
    setOnlineBattleSetup: Dispatch<SetStateAction<OnlineBattleSetup | null>>;
    setOnlineBattleRequest: Dispatch<SetStateAction<unknown>>;
    onlineRoomRef: MutableRefObject<OnlineRoomSession | null>;
    updateOnlineRoom: (
        updater:
            | OnlineRoomSession
            | null
            | ((current: OnlineRoomSession | null) => OnlineRoomSession | null)
    ) => OnlineRoomSession | null;
    sendRoomState: (room?: OnlineRoomSession | null) => Promise<void>;
    setOnlineRoomError: Dispatch<SetStateAction<string | null>>;
    setError: Dispatch<SetStateAction<string | null>>;
    setIsManualSwitchModalOpen: Dispatch<SetStateAction<boolean>>;
    playerTeam: SelectablePokemon[];
    enemyTeam: SelectablePokemon[];
    playerMovesBySlot: PokemonMoveOption[][];
    enemyMovesBySlot: PokemonMoveOption[][];
    battleRuleset: BattleRuleset;
}

export function useBattleEngineLifecycle({
    canvasRef,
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
    const sceneRef = useRef<BattleScene | null>(null);
    const engineRef = useRef<Engine | null>(null);
    const towerVictoryHandledRef = useRef(false);
    const lastRoomStateSentAtRef = useRef(0);
    const lastSentPhaseRef = useRef<string | null>(null);
    const lastSentStatusRef = useRef<string | null>(null);
    const [startingBattle, setStartingBattle] = useState(false);
    const [hud, setHud] = useState<HudState>(INITIAL_HUD);

    function stopBattleEngine(): void {
        sceneRef.current = null;
        engineRef.current?.stop();
        engineRef.current = null;
    }

    useEffect(() => {
        if (mode !== "battle") return;

        let cancelled = false;

        async function startBattleEngine() {
            const canvas = canvasRef.current;
            if (!canvas) return;

            try {
                setStartingBattle(true);
                setError(null);
                setHud(INITIAL_HUD);
                setIsManualSwitchModalOpen(false);
                towerVictoryHandledRef.current = false;
                lastSentPhaseRef.current = null;
                lastSentStatusRef.current = null;

                let finalPlayerCombatants: BattleCombatant[];
                let finalEnemyCombatants: BattleCombatant[];

                if (onlineBattleSetup) {
                    finalPlayerCombatants = onlineBattleSetup.ownerParty;
                    finalEnemyCombatants = onlineBattleSetup.guestParty;
                } else if (towerBattle) {
                    finalPlayerCombatants = towerBattle.playerParty;
                    finalEnemyCombatants = towerBattle.enemyParty;
                } else {
                    const [convertedPlayer, convertedEnemy] = await Promise.all([
                        Promise.all(
                            playerTeam.map(async (p, idx) =>
                                applyChosenMovesToCombatant(
                                    await toBattleCombatant(p, "player"),
                                    playerMovesBySlot[idx]
                                )
                            )
                        ),
                        Promise.all(
                            enemyTeam.map(async (p, idx) =>
                                applyChosenMovesToCombatant(
                                    await toBattleCombatant(p, "enemy"),
                                    enemyMovesBySlot[idx]
                                )
                            )
                        ),
                    ]);
                    if (cancelled) return;

                    finalPlayerCombatants = convertedPlayer;
                    finalEnemyCombatants = convertedEnemy;
                }

                engineRef.current?.stop();
                const engine = new Engine(canvas);
                engineRef.current = engine;

                const scene = new BattleScene(
                    engine,
                    finalPlayerCombatants,
                    finalEnemyCombatants,
                    {
                        ruleset: towerBattle
                            ? { generation: 9, format: "singles", level: 50 }
                            : onlineBattleSetup?.ruleset ?? battleRuleset,
                        remoteOpponent: Boolean(onlineBattleSetup),
                        playerName: onlineBattleSetup
                            ? onlineRoomRef.current?.playerName
                            : undefined,
                        enemyName: onlineBattleSetup
                            ? onlineRoomRef.current?.opponentName ?? "Convidado"
                            : undefined,
                    }
                );
                sceneRef.current = scene;

                engine.events.on("battle:state", (payload: unknown) => {
                    if (!cancelled) {
                        setHud((prev) => mergeHudState(prev, payload));
                        const room = onlineRoomRef.current;
                        const payloadPhase =
                            typeof payload === "object" &&
                            payload !== null &&
                            "phase" in payload &&
                            typeof payload.phase === "string"
                                ? payload.phase
                                : null;
                        const payloadStatus =
                            typeof payload === "object" &&
                            payload !== null &&
                            "statusMessage" in payload &&
                            typeof payload.statusMessage === "string"
                                ? payload.statusMessage
                                : null;

                        const isFinishedPayload = payloadPhase === "finished";
                        const phaseChanged =
                            payloadPhase !== null &&
                            payloadPhase !== lastSentPhaseRef.current;
                        const statusChanged =
                            payloadStatus !== null &&
                            payloadStatus !== lastSentStatusRef.current;

                        if (
                            onlineBattleSetup &&
                            room?.role === "owner" &&
                            (isFinishedPayload ||
                                phaseChanged ||
                                statusChanged ||
                                Date.now() - lastRoomStateSentAtRef.current >= 50)
                        ) {
                            if (payloadPhase !== null) {
                                lastSentPhaseRef.current = payloadPhase;
                            }
                            if (payloadStatus !== null) {
                                lastSentStatusRef.current = payloadStatus;
                            }
                            lastRoomStateSentAtRef.current = Date.now();
                            void room.connection
                                .send("battle-state", payload)
                                .catch((sendError: unknown) =>
                                    setOnlineRoomError(
                                        sendError instanceof Error
                                            ? sendError.message
                                            : "Não foi possível sincronizar a batalha."
                                    )
                                );
                        }
                    }
                });

                engine.events.on("battle:remote-request", (payload: unknown) => {
                    const room = onlineRoomRef.current;
                    if (!onlineBattleSetup || room?.role !== "owner") return;
                    void room.connection
                        .send("opponent-request", payload)
                        .catch((sendError: unknown) =>
                            setOnlineRoomError(
                                sendError instanceof Error
                                    ? sendError.message
                                    : "Não foi possível enviar a ação ao convidado."
                            )
                        );
                });

                engine.events.on("battle:manual-switch-request", () => {
                    if (!cancelled) {
                        setIsManualSwitchModalOpen(true);
                    }
                });

                await scene.init();
                if (cancelled) return;

                engine.setScene(scene);
                engine.start();
                setStartingBattle(false);
            } catch (err) {
                if (!cancelled) {
                    const message =
                        err instanceof Error ? err.message : "Erro ao iniciar a batalha.";
                    if (onlineBattleSetup) {
                        setOnlineRoomError(message);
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
                                .catch((notifyError: unknown) =>
                                    setOnlineRoomError(
                                        notifyError instanceof Error
                                            ? `${message} ${notifyError.message}`
                                            : message
                                    )
                                );
                        }
                        setOnlineBattleSetup(null);
                        setOnlineBattleRequest(null);
                        setMode("setup");
                    } else {
                        setError(message);
                    }
                    setStartingBattle(false);
                }
            }
        }

        void startBattleEngine();

        return () => {
            cancelled = true;
            stopBattleEngine();
        };
    }, [
        mode,
        towerBattle,
        onlineBattleSetup,
        playerTeam,
        enemyTeam,
        playerMovesBySlot,
        enemyMovesBySlot,
        battleRuleset,
    ]);

    useEffect(() => {
        if (mode !== "battle" || !towerBattle || towerVictoryHandledRef.current) return;

        const phase = String(hud.phase ?? "").toLowerCase();
        const hudRecord = hud as unknown as Record<string, unknown>;
        const winner = String(hudRecord.winner ?? hudRecord.result ?? "").toLowerCase();

        const enemyAllFainted = areAllFainted(hud.enemyParty);
        const playerAllFainted = areAllFainted(hud.playerParty);

        const isDefeat =
            playerAllFainted ||
            phase.includes("defeat") ||
            phase.includes("lose") ||
            phase.includes("lost") ||
            winner.includes("enemy") ||
            winner.includes("bot") ||
            winner.includes("defeat") ||
            winner.includes("lose");

        const isPlayerVictory =
            !isDefeat &&
            (enemyAllFainted ||
                phase.includes("victory") ||
                phase.includes("win") ||
                winner.includes("player") ||
                winner.includes("win") ||
                winner.includes("victory"));

        const isAnyEnd =
            isPlayerVictory ||
            isDefeat ||
            phase.includes("gameover") ||
            phase.includes("finished") ||
            phase.includes("ended");

        if (!isAnyEnd) return;

        towerVictoryHandledRef.current = true;
        const onWin = towerBattle.onVictory;
        const partySnapshot = towerBattle.playerParty;

        setTowerBattle(null);
        stopBattleEngine();
        setMode("tower");

        onWin(partySnapshot, isPlayerVictory);
    }, [mode, hud, towerBattle]);

    return {
        canvasRef,
        sceneRef,
        engineRef,
        hud,
        startingBattle,
        stopBattleEngine,
    };
}