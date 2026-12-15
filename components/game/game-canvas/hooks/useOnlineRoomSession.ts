import { BattleSession, EMPTY_REQUEST } from "@/game/online/protocol/battleSession";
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
    resetBothReadyStates,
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
import { applyRoomPresence, dispatchRoomMessage, type RoomMessageHandlers } from "../onlineRoomMessages";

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
    setMode: Dispatch<SetStateAction<SessionMode>>;
    battleRuleset: BattleRuleset;
    setBattleRuleset: Dispatch<SetStateAction<BattleRuleset>>;
    playerTeam: SelectablePokemon[];
    playerMovesBySlot: PokemonMoveOption[][];
    setEnemyTeam: Dispatch<SetStateAction<SelectablePokemon[]>>;
    setEnemyMovesBySlot: Dispatch<SetStateAction<PokemonMoveOption[][]>>;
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

export function useOnlineRoomSession({
    setMode,
    battleRuleset,
    setBattleRuleset,
    playerTeam,
    playerMovesBySlot,
    setEnemyTeam,
    setEnemyMovesBySlot,
}: UseOnlineRoomSessionParams) {
    const [onlineRoom, setOnlineRoom] = useState<OnlineRoomSession>(IDLE_ROOM_SESSION);
    const [onlineRoomError, setOnlineRoomError] = useState("");
    const [roomBusy, setRoomBusy] = useState(false);
    const [onlineBattleSetup, setOnlineBattleSetup] =
        useState<OnlineBattleSetupState>(IDLE_ONLINE_SETUP);
    const [onlineBattleRequest, setOnlineBattleRequest] = useState<SimulatorRequest>(
        EMPTY_REQUEST
    );
    const [onlineBattleState, setOnlineBattleState] = useState<HudState>(INITIAL_HUD);

    const onlineRoomRef = useRef<OnlineRoomSession>(IDLE_ROOM_SESSION);
    const sceneStateRef = useRef<SceneState>(INACTIVE_SCENE_STATE);
    const [battle] = useState(() => new BattleSession());
    const stopBattleEngineRef = useRef<() => void>(() => {});
    const autoJoinHandledRef = useRef(false);
    useEffect(() => () => {
        battle.reset();
        const room = onlineRoomRef.current;
        onlineRoomRef.current = IDLE_ROOM_SESSION;
        if (isActiveRoomSession(room)) void room.connection.close().catch(() => {});
    }, [battle]);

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

    function stopOnlineBattle(): void {
        battle.end();
        setOnlineBattleState(INITIAL_HUD);
        clearActiveScene();
        stopBattleEngineRef.current();
        setOnlineBattleRequest(EMPTY_REQUEST);
        setOnlineBattleSetup(IDLE_ONLINE_SETUP);
        setMode("setup");
    }

    function onBattleEnd(aborted: boolean): void {
        const room = onlineRoomRef.current;
        stopOnlineBattle();
        if (!isActiveRoomSession(room)) return;
        updateOnlineRoom(resetBothReadyStates(room));
        if (aborted) setOnlineRoomError("O anfitrião interrompeu a batalha.");
    }

    async function returnToRoom(aborted = false): Promise<void> {
        const room = onlineRoomRef.current;
        const id = battle.id;
        if (!id || battle.closing || !isActiveRoomSession(room)) return;
        try {
            await battle.deliver(room.connection, aborted ? "battle-aborted" : "battle-finished");
        } catch (err) {
            setOnlineRoomError(formatErrorMessage(err, "Não foi possível avisar o outro jogador."));
        } finally {
            if (battle.matches(id)) onBattleEnd(false);
        }
    }

    async function submitOnlineChoice(choice: string): Promise<void> {
        const room = onlineRoomRef.current;
        if (!isActiveRoomSession(room) || room.role !== "guest" ||
            !onlineBattleSetup.active || !battle.matches(onlineBattleSetup.battleId)) {
            throw new Error("A conexão com a batalha foi encerrada.");
        }
        await battle.deliver(room.connection, "opponent-choice", { choice }, onlineBattleRequest.rqid);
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

    const messageHandlers: RoomMessageHandlers = {
        getRoom: () => onlineRoomRef.current,
        updateRoom: updateOnlineRoom,
        submitOpponentChoice: (choice, rqid) => {
            const current = sceneStateRef.current;
            return current.active && current.scene.submitRemoteOpponentChoice(choice, rqid);
        },
        battle,
        onBattleEnd,
        sendRoomState,
        onOpponentLeft: endRoomBecauseOpponentLeft,
        onError: setOnlineRoomError,
        setBattleRuleset,
        setOnlineBattleSetup,
        setOnlineBattleRequest,
        setOnlineBattleState,
        setMode,
    };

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
                    const current = onlineRoomRef.current;
                    if (!isActiveRoomSession(current) || current.playerId !== player.id) return;
                    void dispatchRoomMessage(msg, messageHandlers).catch((err) =>
                        setOnlineRoomError(
                            formatErrorMessage(
                                err,
                                "Falha ao processar uma mensagem da sala."
                            )
                        )
                    );
                },
                (players) => {
                    const current = onlineRoomRef.current;
                    if (isActiveRoomSession(current) && current.playerId === player.id) {
                        applyRoomPresence(players, messageHandlers);
                    }
                }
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

            battle.reset();
            updateOnlineRoom(session);
            setEnemyTeam([]);
            setEnemyMovesBySlot([]);
            if (role === "owner") {
                await sendRoomState(session);
            } else {
                await connection.send("request-room-state");
            }
            applyRoomPresence(connection.presencePlayers(), messageHandlers);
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
    useEffect(() => { connectToRoomRef.current = connectToRoom; });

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
            const currentTeam = playerTeam;
            const currentMoves = playerMovesBySlot;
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

        const battleId = battle.nextId;
        if (!battle.begin(battleId)) return;
        const setup = {
            ownerParty: room.ownerState.team,
            guestParty: room.guestState.team,
            ruleset: room.settings,
        };
        setRoomBusy(true);
        setOnlineRoomError("");
        try {
            await battle.deliver(room.connection, "battle-start", { setup });
            if (!battle.matches(battleId)) return;
            setOnlineBattleSetup({ ...setup, active: true, battleId });
            setOnlineBattleState(INITIAL_HUD);
            setOnlineBattleRequest(EMPTY_REQUEST);
            setMode("battle");
        } catch (err) {
            if (battle.matches(battleId)) {
                setOnlineRoomError(formatErrorMessage(err, "Não foi possível iniciar a batalha online."));
                await returnToRoom(true);
            }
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

    return {
        onlineRoom,
        battle,
        returnToRoom,
        submitOnlineChoice,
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