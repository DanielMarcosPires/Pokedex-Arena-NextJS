import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { toBattleCombatant } from "@/game/battle/BattleAdapter";
import type { BattleRuleset, SimulatorRequest } from "@/game/battle/pokemonShowdownSimulator";
import type { BattleScene } from "@/game/scenes/BattleScene";
import {
    createPlayerId,
    normalizeRoomCode,
    SupabaseRoomConnection,
    type OnlineRoomPlayer,
    type OnlineRoomRole,
} from "@/game/online/supabaseRoom";
import { INITIAL_HUD, type HudState } from "../../battle-hud/types";
import type { PokemonMoveOption } from "../../team-builder/PokemonActionModal";
import type { SelectablePokemon } from "../../team-builder/PartySlotsPreview";
import { applyChosenMovesToCombatant } from "../gameCanvasHelpers";
import {
    canStartOnlineBattle,
    getMinimumTeamSizeForFormat,
    isActiveRoomSession,
    type ActiveOnlineRoomSession,
    type IdleOnlineRoomSession,
    type OnlineBattleSetupState,
    type OnlineRoomSession,
    type OnlineRoomStateMessage,
    type OpponentPresence,
    type ParticipantReadiness,
} from "../onlineRoomValidation";
import { applyRoomPresence, dispatchRoomMessage } from "../onlineRoomMessages";

type SessionMode = "setup" | "tower" | "battle" | "onlineBattle";

interface CaughtError {
    message: string;
}

interface ActiveSceneState {
    active: true;
    scene: BattleScene;
}

interface InactiveSceneState {
    active: false;
}

export type SceneState = ActiveSceneState | InactiveSceneState;

interface UseOnlineRoomSessionParams {
    mode: SessionMode;
    setMode: Dispatch<SetStateAction<SessionMode>>;
    battleRuleset: BattleRuleset;
    setBattleRuleset: Dispatch<SetStateAction<BattleRuleset>>;
    playerTeam: SelectablePokemon[];
    playerMovesBySlot: PokemonMoveOption[][];
    setEnemyTeam: Dispatch<SetStateAction<SelectablePokemon[]>>;
    setEnemyMovesBySlot: Dispatch<SetStateAction<PokemonMoveOption[][]>>;
    setIsManualSwitchModalOpen: Dispatch<SetStateAction<boolean>>;
}

const DEFAULT_RULESET: BattleRuleset = {
    generation: 9,
    format: "singles",
    level: 50,
};

const IDLE_ROOM_SESSION: IdleOnlineRoomSession = {
    status: "idle",
};

const IDLE_ONLINE_SETUP: OnlineBattleSetupState = {
    active: false,
};

const INACTIVE_SCENE_STATE: SceneState = {
    active: false,
};

const EMPTY_SIMULATOR_REQUEST: SimulatorRequest = {
    phase: "",
    prompt: "",
    availableActions: [],
    active: [],
    forceSwitch: [],
    teamPreview: false,
    rqid: 0,
    side: {
        pokemon: [],
    },
};

function isBrowserWindowAvailable(): boolean {
    return typeof window === "object";
}

function toCaughtError(rawErr: unknown): CaughtError {
    if (typeof rawErr === "object" && rawErr !== null && "message" in rawErr) {
        const rawMessage = (rawErr as { message: unknown }).message;
        if (typeof rawMessage === "string") {
            return { message: rawMessage };
        }
    }
    return { message: "" };
}

function formatErrorMessage(rawErr: unknown, fallbackMessage: string): string {
    const errObj = toCaughtError(rawErr);
    const text = errObj.message.trim();
    if (text.length > 0) return text;
    return fallbackMessage;
}

function normalizeRulesetLevel(ruleset: BattleRuleset): BattleRuleset {
    const validLevel =
        Number.isInteger(ruleset.level) && ruleset.level >= 1 && ruleset.level <= 100
            ? ruleset.level
            : 50;
    return {
        generation: ruleset.generation || DEFAULT_RULESET.generation,
        format: ruleset.format || DEFAULT_RULESET.format,
        level: validLevel,
    };
}

function clearOwnReadyState(room: ActiveOnlineRoomSession): ActiveOnlineRoomSession {
    const cleared: ParticipantReadiness = { ready: false };
    if (room.role === "owner") {
        return { ...room, ownerState: cleared };
    }
    return { ...room, guestState: cleared };
}

function resetBothReadyStates(room: ActiveOnlineRoomSession): ActiveOnlineRoomSession {
    const cleared: ParticipantReadiness = { ready: false };
    return {
        ...room,
        ownerState: cleared,
        guestState: cleared,
    };
}

export function useOnlineRoomSession({
    mode,
    setMode,
    battleRuleset,
    setBattleRuleset,
    playerTeam,
    playerMovesBySlot,
    setEnemyTeam,
    setEnemyMovesBySlot,
    setIsManualSwitchModalOpen,
}: UseOnlineRoomSessionParams) {
    const [onlineRoom, setOnlineRoom] = useState<OnlineRoomSession>(IDLE_ROOM_SESSION);
    const [onlineRoomError, setOnlineRoomError] = useState("");
    const [roomBusy, setRoomBusy] = useState(false);
    const [onlineBattleSetup, setOnlineBattleSetup] =
        useState<OnlineBattleSetupState>(IDLE_ONLINE_SETUP);
    const [onlineBattleRequest, setOnlineBattleRequest] = useState<SimulatorRequest>(
        EMPTY_SIMULATOR_REQUEST
    );
    const [onlineBattleState, setOnlineBattleState] = useState<HudState>(INITIAL_HUD);

    const onlineRoomRef = useRef<OnlineRoomSession>(IDLE_ROOM_SESSION);
    const sceneStateRef = useRef<SceneState>(INACTIVE_SCENE_STATE);
    const pendingGuestChoiceRef = useRef("");
    const stopBattleEngineRef = useRef<() => void>(() => {});
    const autoJoinHandledRef = useRef(false);
    const onlineBattleEndHandledRef = useRef(false);

    const playerTeamRef = useRef(playerTeam);
    const playerMovesRef = useRef(playerMovesBySlot);
    const setEnemyTeamRef = useRef(setEnemyTeam);
    const setEnemyMovesRef = useRef(setEnemyMovesBySlot);

    playerTeamRef.current = playerTeam;
    playerMovesRef.current = playerMovesBySlot;
    setEnemyTeamRef.current = setEnemyTeam;
    setEnemyMovesRef.current = setEnemyMovesBySlot;

    function updateOnlineRoom(
        updater:
            | OnlineRoomSession
            | ((cur: OnlineRoomSession) => OnlineRoomSession)
    ): OnlineRoomSession {
        const next =
            typeof updater === "function" ? updater(onlineRoomRef.current) : updater;
        onlineRoomRef.current = next;
        setOnlineRoom(next);
        return next;
    }

    function setActiveScene(scene: BattleScene): void {
        sceneStateRef.current = { active: true, scene };
    }

    function clearActiveScene(): void {
        sceneStateRef.current = INACTIVE_SCENE_STATE;
    }

    function ownRoomReady(room: OnlineRoomSession): boolean {
        if (!isActiveRoomSession(room)) return false;
        return room.role === "owner" ? room.ownerState.ready : room.guestState.ready;
    }

    function opponentRoomReady(room: OnlineRoomSession): boolean {
        if (!isActiveRoomSession(room)) return false;
        return room.role === "owner" ? room.guestState.ready : room.ownerState.ready;
    }

    function makeRoomStateMessage(room: ActiveOnlineRoomSession): OnlineRoomStateMessage {
        const guestName =
            room.role === "guest"
                ? room.playerName
                : room.opponent.connected
                  ? room.opponent.name
                  : "";

        return {
            ownerId: room.ownerId,
            ownerName: room.ownerName,
            guestName,
            ownerReady: room.ownerState.ready,
            guestReady: room.guestState.ready,
            settings: normalizeRulesetLevel(room.settings),
        };
    }

    async function sendRoomState(
        room: OnlineRoomSession = onlineRoomRef.current
    ): Promise<void> {
        if (!isActiveRoomSession(room) || room.role !== "owner") return;
        await room.connection.send("room-state", makeRoomStateMessage(room));
    }

    const sendRoomStateRef = useRef(sendRoomState);
    sendRoomStateRef.current = sendRoomState;

    function stopOnlineBattle(): void {
        pendingGuestChoiceRef.current = "";
        onlineBattleEndHandledRef.current = false;
        clearActiveScene();
        stopBattleEngineRef.current();
        setIsManualSwitchModalOpen(false);
        setOnlineBattleRequest(EMPTY_SIMULATOR_REQUEST);
        setOnlineBattleSetup(IDLE_ONLINE_SETUP);
        setMode("setup");
    }

    async function endRoomBecauseOpponentLeft(): Promise<void> {
        const room = onlineRoomRef.current;
        if (!isActiveRoomSession(room)) return;
        stopOnlineBattle();
        updateOnlineRoom(IDLE_ROOM_SESSION);
        setOnlineRoomError("O outro jogador saiu da sala.");
        try {
            await room.connection.close();
        } catch (err) {
            const msg = formatErrorMessage(
                err,
                "A sala foi encerrada localmente, mas houve um erro ao desconectar."
            );
            setOnlineRoomError(
                msg.includes("A sala foi encerrada")
                    ? msg
                    : `${msg} A sala foi encerrada localmente.`
            );
        }
    }

    const messageHandlers = {
        getRoom: () => onlineRoomRef.current,
        updateRoom: updateOnlineRoom,
        getSceneState: () => sceneStateRef.current,
        setActiveScene,
        clearActiveScene,
        getPendingGuestChoice: () => pendingGuestChoiceRef.current,
        setPendingGuestChoice: (choice: string) => {
            pendingGuestChoiceRef.current = choice;
        },
        sendRoomState: (r: OnlineRoomSession = onlineRoomRef.current) =>
            sendRoomStateRef.current(r),
        onOpponentLeft: endRoomBecauseOpponentLeft,
        onError: setOnlineRoomError,
        setBattleRuleset,
        setOnlineBattleSetup,
        setOnlineBattleRequest,
        setOnlineBattleState,
        setMode,
        resetEndFlag: () => {
            onlineBattleEndHandledRef.current = false;
        },
    };

    useEffect(() => {
        if (
            sceneStateRef.current.active &&
            pendingGuestChoiceRef.current.length > 0
        ) {
            const queued = pendingGuestChoiceRef.current;
            pendingGuestChoiceRef.current = "";
            sceneStateRef.current.scene.submitRemoteOpponentChoice(queued);
        }
    }, [mode, onlineBattleSetup]);

    async function connectToRoom(
        code: string,
        role: OnlineRoomRole,
        playerName: string
    ): Promise<void> {
        setRoomBusy(true);
        setOnlineRoomError("");

        try {
            const normalizedCode = normalizeRoomCode(code);
            if (normalizedCode.length !== 8) {
                throw { message: "O código da sala deve ter 8 caracteres." };
            }
            const player: OnlineRoomPlayer = {
                id: createPlayerId(),
                name: playerName.trim().slice(0, 24),
                role,
            };
            const settings = normalizeRulesetLevel(battleRuleset);

            const connection = await SupabaseRoomConnection.join(
                normalizedCode,
                player,
                (msg) => {
                    void dispatchRoomMessage(msg, messageHandlers).catch((err) =>
                        setOnlineRoomError(
                            formatErrorMessage(
                                err,
                                "Falha ao processar uma mensagem da sala."
                            )
                        )
                    );
                },
                (players) => applyRoomPresence(players, messageHandlers)
            );

            const players = connection.presencePlayers();
            const ownerList: OnlineRoomPlayer[] = [];
            const guestList: OnlineRoomPlayer[] = [];

            for (let i = 0; i < players.length; i += 1) {
                const currentPlayer = players[i];
                if (currentPlayer.role === "owner") {
                    ownerList.push(currentPlayer);
                } else if (
                    currentPlayer.role === "guest" &&
                    currentPlayer.id !== player.id
                ) {
                    guestList.push(currentPlayer);
                }
            }

            const hasOwner = ownerList.length > 0;
            const hasGuest = guestList.length > 0;
            const owner = hasOwner ? ownerList[0] : player;
            const guest = hasGuest ? guestList[0] : player;

            if (role === "owner" && hasOwner && owner.id !== player.id) {
                await connection.close();
                throw { message: "Este código já está sendo usado por outra sala." };
            }
            if (role === "guest" && !hasOwner) {
                await connection.close();
                throw { message: "Sala não encontrada. Confira o código e tente novamente." };
            }
            if (role === "guest" && hasGuest) {
                await connection.close();
                throw { message: "Esta sala já está ocupada por outro convidado." };
            }

            const opponent: OpponentPresence =
                role === "guest"
                    ? hasOwner
                        ? { connected: true, id: owner.id, name: owner.name }
                        : { connected: false }
                    : hasGuest
                      ? { connected: true, id: guest.id, name: guest.name }
                      : { connected: false };

            const session: ActiveOnlineRoomSession = {
                status: "connected",
                connection,
                code: normalizedCode,
                role,
                playerId: player.id,
                playerName: player.name,
                ownerId: role === "owner" ? player.id : owner.id,
                ownerName: role === "owner" ? player.name : owner.name,
                opponent,
                ownerState: { ready: false },
                guestState: { ready: false },
                settings,
            };

            updateOnlineRoom(session);
            setEnemyTeamRef.current([]);
            setEnemyMovesRef.current([]);
            if (role === "owner") {
                await sendRoomState(session);
            } else {
                await connection.send("request-room-state");
            }
            applyRoomPresence(players, messageHandlers);
        } catch (err) {
            setOnlineRoomError(
                formatErrorMessage(
                    err,
                    "Não foi possível conectar à sala."
                )
            );
        } finally {
            setRoomBusy(false);
        }
    }

    const connectToRoomRef = useRef(connectToRoom);
    connectToRoomRef.current = connectToRoom;

    async function leaveOnlineRoom(notifyOpponent: boolean = true): Promise<void> {
        const room = onlineRoomRef.current;
        if (!isActiveRoomSession(room)) return;
        stopOnlineBattle();
        updateOnlineRoom(IDLE_ROOM_SESSION);
        setOnlineRoomError("");

        if (isBrowserWindowAvailable()) {
            const url = new URL(window.location.href);
            url.searchParams.delete("room");
            window.history.replaceState({}, "", url.toString());
        }

        let sendErrorMessage = "";
        try {
            if (notifyOpponent) await room.connection.send("player-left");
        } catch (err) {
            sendErrorMessage = formatErrorMessage(
                err,
                "Não foi possível avisar o outro jogador; a conexão foi encerrada."
            );
        }
        try {
            await room.connection.close();
        } catch (err) {
            setOnlineRoomError(
                formatErrorMessage(
                    err,
                    "Não foi possível desconectar da sala."
                )
            );
        }
        if (sendErrorMessage.length > 0) {
            setOnlineRoomError(
                sendErrorMessage.includes("a conexão foi encerrada")
                    ? sendErrorMessage
                    : `${sendErrorMessage} A conexão foi encerrada localmente.`
            );
        }
    }

    async function toggleOnlineReady(): Promise<void> {
        const room = onlineRoomRef.current;
        if (!isActiveRoomSession(room)) return;
        setRoomBusy(true);
        setOnlineRoomError("");
        try {
            const isOwner = room.role === "owner";
            if (ownRoomReady(room)) {
                const nextRoom = clearOwnReadyState(room);
                updateOnlineRoom(nextRoom);
                if (isOwner) {
                    await sendRoomState(nextRoom);
                } else {
                    await room.connection.send("guest-ready", {
                        ready: false,
                        name: room.playerName,
                    });
                }
                return;
            }

            const minSize = getMinimumTeamSizeForFormat(room.settings.format);
            const currentTeam = playerTeamRef.current;
            const currentMoves = playerMovesRef.current;
            if (currentTeam.length < minSize) {
                throw {
                    message: `Escolha pelo menos ${minSize} Pokémon antes de confirmar.`,
                };
            }

            const party = [];
            for (let idx = 0; idx < currentTeam.length; idx += 1) {
                const poke = currentTeam[idx];
                const baseCombatant = await toBattleCombatant(poke, "player");
                const chosenMoves = idx < currentMoves.length ? currentMoves[idx] : [];
                party.push(applyChosenMovesToCombatant(baseCombatant, chosenMoves));
            }

            const readyState: ParticipantReadiness = { ready: true, team: party };
            const nextRoom: ActiveOnlineRoomSession = isOwner
                ? { ...room, ownerState: readyState }
                : { ...room, guestState: readyState };
            updateOnlineRoom(nextRoom);

            if (isOwner) {
                await sendRoomState(nextRoom);
            } else {
                await room.connection.send("guest-ready", {
                    ready: true,
                    name: room.playerName,
                    party,
                });
            }
        } catch (err) {
            setOnlineRoomError(
                formatErrorMessage(
                    err,
                    "Não foi possível confirmar o time."
                )
            );
        } finally {
            setRoomBusy(false);
        }
    }

    async function startOnlineBattle(): Promise<void> {
        const room = onlineRoomRef.current;
        if (
            !canStartOnlineBattle(room) ||
            !isActiveRoomSession(room) ||
            !room.ownerState.ready ||
            !room.guestState.ready
        ) {
            setOnlineRoomError(
                "Os dois jogadores precisam estar conectados e confirmar seus times."
            );
            return;
        }

        const setupState: OnlineBattleSetupState = {
            active: true,
            ownerParty: room.ownerState.team,
            guestParty: room.guestState.team,
            ruleset: room.settings,
        };
        setRoomBusy(true);
        setOnlineRoomError("");
        try {
            await room.connection.send("battle-start", {
                ownerParty: setupState.ownerParty,
                guestParty: setupState.guestParty,
                ruleset: setupState.ruleset,
            });
            setOnlineBattleSetup(setupState);
            setOnlineBattleState(INITIAL_HUD);
            setOnlineBattleRequest(EMPTY_SIMULATOR_REQUEST);
            onlineBattleEndHandledRef.current = false;
            setMode("battle");
        } catch (err) {
            setOnlineRoomError(
                formatErrorMessage(
                    err,
                    "Não foi possível iniciar a batalha online."
                )
            );
        } finally {
            setRoomBusy(false);
        }
    }

    function invalidateOnlineRoomReady(target: "player" | "enemy"): void {
        const room = onlineRoomRef.current;
        if (target !== "player" || !isActiveRoomSession(room) || !ownRoomReady(room)) {
            return;
        }

        const nextRoom = clearOwnReadyState(room);
        updateOnlineRoom(nextRoom);

        const req =
            room.role === "owner"
                ? sendRoomState(nextRoom)
                : room.connection.send("guest-ready", {
                      ready: false,
                      name: room.playerName,
                  });
        void req.catch((err) =>
            setOnlineRoomError(
                formatErrorMessage(
                    err,
                    "Não foi possível atualizar a confirmação do time."
                )
            )
        );
    }

    function handleRoomSettingsChange(settings: BattleRuleset): void {
        const room = onlineRoomRef.current;
        if (!isActiveRoomSession(room) || room.role !== "owner") return;
        const normalized = normalizeRulesetLevel(settings);
        setBattleRuleset(normalized);
        const nextRoom = resetBothReadyStates({ ...room, settings: normalized });
        updateOnlineRoom(nextRoom);
        void sendRoomState(nextRoom).catch((err) =>
            setOnlineRoomError(
                formatErrorMessage(
                    err,
                    "Não foi possível atualizar as regras da sala."
                )
            )
        );
    }

    useEffect(() => {
        if (autoJoinHandledRef.current || !isBrowserWindowAvailable()) return;
        const params = new URLSearchParams(window.location.search);
        const inviteCode = params.get("room");
        if (!inviteCode || inviteCode.trim().length === 0) return;
        autoJoinHandledRef.current = true;
        void connectToRoomRef.current(inviteCode, "guest", "Jogador");
    }, []);

    useEffect(() => {
        if (
            mode !== "battle" ||
            !onlineBattleSetup.active ||
            onlineBattleState.phase !== "finished"
        ) {
            return;
        }
        if (onlineBattleEndHandledRef.current) return;
        onlineBattleEndHandledRef.current = true;

        const room = onlineRoomRef.current;
        if (!isActiveRoomSession(room) || room.role !== "owner") {
            return;
        }

        const nextRoom = resetBothReadyStates(room);
        updateOnlineRoom(nextRoom);
        void (async () => {
            try {
                await room.connection.send("battle-finished");
                await sendRoomStateRef.current(nextRoom);
            } catch (err) {
                setOnlineRoomError(
                    formatErrorMessage(
                        err,
                        "A batalha terminou, mas não foi possível notificar a sala."
                    )
                );
            } finally {
                stopOnlineBattle();
            }
        })();
    }, [mode, onlineBattleSetup, onlineBattleState.phase]);

    return {
        onlineRoom,
        onlineRoomRef,
        sceneStateRef,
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
        stopOnlineBattle,
    };
}