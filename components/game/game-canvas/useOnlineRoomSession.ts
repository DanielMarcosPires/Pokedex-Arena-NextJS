import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { toBattleCombatant } from "@/game/battle/BattleAdapter";
import type { BattleCombatant } from "@/game/battle/BattleStats";
import type { BattleRuleset, SimulatorRequest } from "@/game/battle/pokemonShowdownSimulator";
import type { BattleScene } from "@/game/scenes/BattleScene";
import {
    createPlayerId,
    normalizeRoomCode,
    SupabaseRoomConnection,
    type OnlineRoomMessage,
    type OnlineRoomPlayer,
    type OnlineRoomRole,
} from "@/game/online/supabaseRoom";
import { INITIAL_HUD, mergeHudState, type HudState } from "../battle-hud/types";
import type { PokemonMoveOption } from "../team-builder/PokemonActionModal";
import type { SelectablePokemon } from "../team-builder/PartySlotsPreview";
import { applyChosenMovesToCombatant } from "./gameCanvasHelpers";
import {
    isBattleParty,
    isBattleRuleset,
    isOnlineRoomStateMessage,
    type OnlineBattleSetup,
    type OnlineRoomSession,
    type OnlineRoomStateMessage,
} from "./onlineRoomValidation";

interface UseOnlineRoomSessionParams {
    mode: "setup" | "tower" | "battle" | "onlineBattle";
    setMode: Dispatch<SetStateAction<"setup" | "tower" | "battle" | "onlineBattle">>;
    battleRuleset: BattleRuleset;
    setBattleRuleset: Dispatch<SetStateAction<BattleRuleset>>;
    playerTeam: SelectablePokemon[];
    playerMovesBySlot: PokemonMoveOption[][];
    setEnemyTeam: Dispatch<SetStateAction<SelectablePokemon[]>>;
    setEnemyMovesBySlot: Dispatch<SetStateAction<PokemonMoveOption[][]>>;
    setIsManualSwitchModalOpen: Dispatch<SetStateAction<boolean>>;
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
    const [onlineRoom, setOnlineRoom] = useState<OnlineRoomSession | null>(null);
    const onlineRoomRef = useRef<OnlineRoomSession | null>(null);
    const sceneRef = useRef<BattleScene | null>(null);
    const stopBattleEngineRef = useRef<() => void>(() => {});
    const [onlineRoomError, setOnlineRoomError] = useState<string | null>(null);
    const [roomBusy, setRoomBusy] = useState(false);
    const [onlineBattleSetup, setOnlineBattleSetup] = useState<OnlineBattleSetup | null>(null);
    const [onlineBattleRequest, setOnlineBattleRequest] = useState<SimulatorRequest | null>(null);
    const [onlineBattleState, setOnlineBattleState] = useState<HudState>(INITIAL_HUD);
    const autoJoinHandledRef = useRef(false);
    const onlineBattleEndHandledRef = useRef(false);
    const connectToRoomRef = useRef<
        (code: string, role: OnlineRoomRole, name: string) => Promise<void>
    >(async () => {});
    const sendRoomStateRef = useRef<(room?: OnlineRoomSession | null) => Promise<void>>(
        async () => {}
    );

    function updateOnlineRoom(
        updater:
            | OnlineRoomSession
            | null
            | ((current: OnlineRoomSession | null) => OnlineRoomSession | null)
    ): OnlineRoomSession | null {
        const next =
            typeof updater === "function" ? updater(onlineRoomRef.current) : updater;
        onlineRoomRef.current = next;
        setOnlineRoom(next);
        return next;
    }

    function ownRoomReady(room: OnlineRoomSession): boolean {
        return room.role === "owner" ? room.ownerReady : room.guestReady;
    }

    function opponentRoomReady(room: OnlineRoomSession): boolean {
        return room.role === "owner" ? room.guestReady : room.ownerReady;
    }

    function makeRoomStateMessage(room: OnlineRoomSession): OnlineRoomStateMessage {
        return {
            ownerId: room.ownerId,
            ownerName: room.ownerName,
            guestName: room.role === "guest" ? room.playerName : room.opponentName,
            ownerReady: room.ownerReady,
            guestReady: room.guestReady,
            settings: { ...room.settings, level: room.settings.level ?? 50 },
        };
    }

    async function sendRoomState(room = onlineRoomRef.current): Promise<void> {
        if (!room || room.role !== "owner") return;
        await room.connection.send("room-state", makeRoomStateMessage(room));
    }

    useEffect(() => {
        sendRoomStateRef.current = sendRoomState;
    });

    function stopOnlineBattle(): void {
        stopBattleEngineRef.current();
        setIsManualSwitchModalOpen(false);
        setOnlineBattleRequest(null);
        setOnlineBattleSetup(null);
        setMode("setup");
    }

    async function endRoomBecauseOpponentLeft(): Promise<void> {
        const room = onlineRoomRef.current;
        if (!room) return;
        stopOnlineBattle();
        updateOnlineRoom(null);
        setOnlineRoomError("O outro jogador saiu da sala.");
        try {
            await room.connection.close();
        } catch (closeError) {
            setOnlineRoomError(
                closeError instanceof Error
                    ? `${closeError.message} A sala foi encerrada localmente.`
                    : "A sala foi encerrada localmente, mas houve um erro ao desconectar."
            );
        }
    }

    function handleRoomPresence(players: OnlineRoomPlayer[]): void {
        const room = onlineRoomRef.current;
        if (!room) return;
        const opponent = players.find((player) => player.role !== room.role);
        const opponentConnected = Boolean(opponent);
        const nextRoom: OnlineRoomSession = {
            ...room,
            opponentId: opponent?.id ?? null,
            opponentName: opponent?.name ?? null,
            opponentConnected,
        };
        updateOnlineRoom(nextRoom);

        if (room.opponentConnected && !opponentConnected) {
            void endRoomBecauseOpponentLeft();
        } else if (room.role === "owner" && opponentConnected) {
            void sendRoomState(nextRoom).catch((sendError: unknown) =>
                setOnlineRoomError(
                    sendError instanceof Error
                        ? sendError.message
                        : "Não foi possível atualizar a sala."
                )
            );
        }
    }

    async function handleRoomMessage(message: OnlineRoomMessage): Promise<void> {
        const room = onlineRoomRef.current;
        if (!room) return;

        if (message.type === "request-room-state" && room.role === "owner") {
            await sendRoomState(room);
            return;
        }

        if (message.type === "room-state" && room.role === "guest") {
            if (room.ownerId && message.senderId !== room.ownerId) return;
            if (!isOnlineRoomStateMessage(message.payload)) {
                setOnlineRoomError("A configuração recebida da sala é inválida.");
                return;
            }
            const state = message.payload;
            const nextRoom = {
                ...room,
                ownerId: state.ownerId,
                ownerName: state.ownerName,
                ownerReady: state.ownerReady,
                guestReady: state.guestReady,
                ownerTeam: state.ownerReady ? room.ownerTeam : null,
                guestTeam: state.guestReady ? room.guestTeam : null,
                settings: state.settings,
            };
            updateOnlineRoom(nextRoom);
            setBattleRuleset(state.settings);
            return;
        }

        if (message.type === "guest-ready" && room.role === "owner") {
            const data = message.payload as {
                ready?: unknown;
                name?: unknown;
                party?: unknown;
            } | null;
            if (
                (room.opponentId && message.senderId !== room.opponentId) ||
                !data ||
                typeof data.ready !== "boolean" ||
                (data.ready && !isBattleParty(data.party))
            ) {
                return;
            }
            if (
                data.ready &&
                isBattleParty(data.party) &&
                data.party.length < (room.settings.format === "doubles" ? 2 : 1)
            ) {
                setOnlineRoomError("O time do convidado não atende ao formato da sala.");
                return;
            }
            const nextRoom = {
                ...room,
                opponentId: message.senderId,
                opponentConnected: true,
                guestReady: data.ready,
                guestTeam: data.ready ? (data.party as BattleCombatant[]) : null,
                opponentName: typeof data.name === "string" ? data.name : room.opponentName,
            };
            updateOnlineRoom(nextRoom);
            await sendRoomStateRef.current(nextRoom);
            return;
        }

        if (message.type === "battle-start" && room.role === "guest") {
            if (room.ownerId && message.senderId !== room.ownerId) return;
            if (!message.payload) return;
            const data = message.payload as Partial<OnlineBattleSetup>;
            if (
                !isBattleParty(data.ownerParty) ||
                !isBattleParty(data.guestParty) ||
                !isBattleRuleset(data.ruleset) ||
                (data.ruleset.format === "doubles" &&
                    (data.ownerParty.length < 2 || data.guestParty.length < 2))
            ) {
                setOnlineRoomError("A configuração da batalha recebida é inválida.");
                return;
            }
            setOnlineBattleSetup({
                ownerParty: data.ownerParty,
                guestParty: data.guestParty,
                ruleset: data.ruleset,
            });
            setOnlineBattleRequest(null);
            setOnlineBattleState(INITIAL_HUD);
            onlineBattleEndHandledRef.current = false;
            setMode("onlineBattle");
            return;
        }

        if (message.type === "opponent-request" && room.role === "guest") {
            const isFromOwner =
                (room.ownerId && message.senderId === room.ownerId) ||
                (!room.ownerId &&
                    (!room.opponentId || message.senderId === room.opponentId));

            if (isFromOwner && message.payload) {
                if (!room.ownerId && message.senderId) {
                    updateOnlineRoom((current) =>
                        current ? { ...current, ownerId: message.senderId! } : current
                    );
                }
                setOnlineBattleRequest(message.payload as SimulatorRequest);
            }
            return;
        }

        if (message.type === "opponent-choice" && room.role === "owner") {
            const data = message.payload as { choice?: unknown } | null;
            const isValidSender = room.opponentId
                ? message.senderId === room.opponentId
                : Boolean(message.senderId);
            if (isValidSender && typeof data?.choice === "string") {
                if (!room.opponentId && message.senderId) {
                    const nextOpponentId = message.senderId;
                    updateOnlineRoom((current) =>
                        current
                            ? { ...current, opponentId: nextOpponentId, opponentConnected: true }
                            : current
                    );
                }
                sceneRef.current?.submitRemoteOpponentChoice(data.choice);
            }
            return;
        }

        if (message.type === "battle-state" && room.role === "guest") {
            if (room.ownerId && message.senderId !== room.ownerId) return;
            if (!message.payload) return;
            setOnlineBattleState((current) => mergeHudState(current, message.payload));
            return;
        }

        if (message.type === "battle-finished" && room.role === "guest") {
            if (room.ownerId && message.senderId !== room.ownerId) return;
            setOnlineBattleState((current) => ({
                ...current,
                phase: "finished",
            }));
            return;
        }

        if (message.type === "player-left" && message.senderId === room.opponentId) {
            await endRoomBecauseOpponentLeft();
        }
    }

    async function connectToRoom(
        code: string,
        role: OnlineRoomRole,
        playerName: string
    ): Promise<void> {
        setRoomBusy(true);
        setOnlineRoomError(null);
        let connection: SupabaseRoomConnection | null = null;
        try {
            const normalizedCode = normalizeRoomCode(code);
            if (normalizedCode.length !== 8) {
                throw new Error("O código da sala deve ter 8 caracteres.");
            }
            const player: OnlineRoomPlayer = {
                id: createPlayerId(),
                name: playerName.trim().slice(0, 24),
                role,
            };
            const settings = { ...battleRuleset, level: battleRuleset.level ?? 50 };
            connection = await SupabaseRoomConnection.join(
                normalizedCode,
                player,
                (message) => {
                    void handleRoomMessage(message).catch((messageError: unknown) =>
                        setOnlineRoomError(
                            messageError instanceof Error
                                ? messageError.message
                                : "Falha ao processar uma mensagem da sala."
                        )
                    );
                },
                handleRoomPresence
            );
            const players = connection.presencePlayers();
            const owner = players.find((entry) => entry.role === "owner");
            const guest = players.find(
                (entry) => entry.role === "guest" && entry.id !== player.id
            );

            if (role === "owner" && owner && owner.id !== player.id) {
                await connection.close();
                connection = null;
                throw new Error("Este código já está sendo usado por outra sala.");
            }
            if (role === "guest" && !owner) {
                await connection.close();
                connection = null;
                throw new Error("Sala não encontrada. Confira o código e tente novamente.");
            }
            if (role === "guest" && guest) {
                await connection.close();
                connection = null;
                throw new Error("Esta sala já está ocupada por outro convidado.");
            }

            const session: OnlineRoomSession = {
                connection,
                code: normalizedCode,
                role,
                playerId: player.id,
                playerName: player.name,
                ownerId: role === "owner" ? player.id : owner?.id ?? "",
                ownerName: role === "owner" ? player.name : owner?.name ?? "Anfitrião",
                opponentId: role === "owner" ? guest?.id ?? null : owner?.id ?? null,
                opponentName: role === "owner" ? guest?.name ?? null : owner?.name ?? null,
                opponentConnected: Boolean(role === "guest" ? owner : guest),
                ownerReady: false,
                guestReady: false,
                ownerTeam: null,
                guestTeam: null,
                settings,
            };
            updateOnlineRoom(session);
            setEnemyTeam([]);
            setEnemyMovesBySlot([]);
            if (role === "owner") {
                await sendRoomState(session);
            } else {
                await connection.send("request-room-state");
            }
            handleRoomPresence(players);
            connection = null;
        } catch (connectError) {
            if (connection) {
                if (onlineRoomRef.current?.connection === connection) {
                    updateOnlineRoom(null);
                }
                try {
                    await connection.close();
                } catch (closeError) {
                    setOnlineRoomError(
                        closeError instanceof Error
                            ? `${connectError instanceof Error ? connectError.message : "Falha na conexão."} ${closeError.message}`
                            : "Falha ao criar a sala e também ao encerrar a conexão."
                    );
                    return;
                }
            }
            setOnlineRoomError(
                connectError instanceof Error
                    ? connectError.message
                    : "Não foi possível conectar à sala."
            );
        } finally {
            setRoomBusy(false);
        }
    }

    async function leaveOnlineRoom(notifyOpponent = true): Promise<void> {
        const room = onlineRoomRef.current;
        if (!room) return;
        stopOnlineBattle();
        updateOnlineRoom(null);
        setOnlineRoomError(null);
        if (typeof window !== "undefined") {
            const url = new URL(window.location.href);
            url.searchParams.delete("room");
            window.history.replaceState({}, "", url.toString());
        }
        let sendError: unknown;
        try {
            if (notifyOpponent) await room.connection.send("player-left");
        } catch (leaveError) {
            sendError = leaveError;
        }
        try {
            await room.connection.close();
        } catch (closeError) {
            setOnlineRoomError(
                closeError instanceof Error
                    ? closeError.message
                    : "Não foi possível desconectar da sala."
            );
        }
        if (sendError) {
            setOnlineRoomError(
                sendError instanceof Error
                    ? `${sendError.message} A conexão foi encerrada localmente.`
                    : "Não foi possível avisar o outro jogador; a conexão foi encerrada."
            );
        }
    }

    async function toggleOnlineReady(): Promise<void> {
        const room = onlineRoomRef.current;
        if (!room) return;
        setRoomBusy(true);
        setOnlineRoomError(null);
        try {
            if (ownRoomReady(room)) {
                const nextRoom =
                    room.role === "owner"
                        ? { ...room, ownerReady: false, ownerTeam: null }
                        : { ...room, guestReady: false, guestTeam: null };
                updateOnlineRoom(nextRoom);
                if (room.role === "owner") {
                    await sendRoomState(nextRoom);
                } else {
                    await room.connection.send("guest-ready", {
                        ready: false,
                        name: room.playerName,
                    });
                }
                return;
            }

            const minimumTeamSize = room.settings.format === "doubles" ? 2 : 1;
            if (playerTeam.length < minimumTeamSize) {
                throw new Error(
                    `Escolha pelo menos ${minimumTeamSize} Pokémon antes de confirmar.`
                );
            }
            const party = await Promise.all(
                playerTeam.map(async (pokemon, index) =>
                    applyChosenMovesToCombatant(
                        await toBattleCombatant(pokemon, "player"),
                        playerMovesBySlot[index]
                    )
                )
            );
            if (room.role === "owner") {
                const nextRoom = {
                    ...room,
                    ownerReady: true,
                    ownerTeam: party,
                };
                updateOnlineRoom(nextRoom);
                await sendRoomState(nextRoom);
            } else {
                const nextRoom = {
                    ...room,
                    guestReady: true,
                    guestTeam: party,
                };
                updateOnlineRoom(nextRoom);
                await room.connection.send("guest-ready", {
                    ready: true,
                    name: room.playerName,
                    party,
                });
            }
        } catch (readyError) {
            setOnlineRoomError(
                readyError instanceof Error
                    ? readyError.message
                    : "Não foi possível confirmar o time."
            );
        } finally {
            setRoomBusy(false);
        }
    }

    async function startOnlineBattle(): Promise<void> {
        const room = onlineRoomRef.current;
        if (
            !room ||
            room.role !== "owner" ||
            !room.opponentConnected ||
            !room.ownerReady ||
            !room.guestReady ||
            !room.ownerTeam ||
            !room.guestTeam ||
            room.ownerTeam.length < (room.settings.format === "doubles" ? 2 : 1) ||
            room.guestTeam.length < (room.settings.format === "doubles" ? 2 : 1)
        ) {
            setOnlineRoomError(
                "Os dois jogadores precisam estar conectados e confirmar seus times."
            );
            return;
        }

        const setup: OnlineBattleSetup = {
            ownerParty: room.ownerTeam,
            guestParty: room.guestTeam,
            ruleset: room.settings,
        };
        setRoomBusy(true);
        setOnlineRoomError(null);
        try {
            await room.connection.send("battle-start", setup);
            setOnlineBattleSetup(setup);
            setOnlineBattleState(INITIAL_HUD);
            setOnlineBattleRequest(null);
            onlineBattleEndHandledRef.current = false;
            setMode("battle");
        } catch (startError) {
            setOnlineRoomError(
                startError instanceof Error
                    ? startError.message
                    : "Não foi possível iniciar a batalha online."
            );
        } finally {
            setRoomBusy(false);
        }
    }

    function invalidateOnlineRoomReady(target: "player" | "enemy"): void {
        const room = onlineRoomRef.current;
        if (target !== "player" || !room || !ownRoomReady(room)) return;

        const nextRoom =
            room.role === "owner"
                ? { ...room, ownerReady: false, ownerTeam: null }
                : { ...room, guestReady: false, guestTeam: null };
        updateOnlineRoom(nextRoom);
        const updatePromise =
            room.role === "owner"
                ? sendRoomState(nextRoom)
                : room.connection.send("guest-ready", {
                      ready: false,
                      name: room.playerName,
                  });
        void updatePromise.catch((updateError: unknown) =>
            setOnlineRoomError(
                updateError instanceof Error
                    ? updateError.message
                    : "Não foi possível atualizar a confirmação do time."
            )
        );
    }

    function handleRoomSettingsChange(settings: BattleRuleset): void {
        const room = onlineRoomRef.current;
        if (!room || room.role !== "owner") return;
        setBattleRuleset(settings);
        const nextRoom = {
            ...room,
            settings,
            ownerReady: false,
            guestReady: false,
            ownerTeam: null,
            guestTeam: null,
        };
        updateOnlineRoom(nextRoom);
        void sendRoomState(nextRoom).catch((settingsError: unknown) =>
            setOnlineRoomError(
                settingsError instanceof Error
                    ? settingsError.message
                    : "Não foi possível atualizar as regras da sala."
            )
        );
    }

    useEffect(() => {
        connectToRoomRef.current = connectToRoom;
    });

    useEffect(() => {
        if (autoJoinHandledRef.current || typeof window === "undefined") return;
        const inviteCode = new URLSearchParams(window.location.search).get("room");
        if (!inviteCode) return;
        autoJoinHandledRef.current = true;
        void connectToRoomRef.current(inviteCode, "guest", "Jogador");
    }, []);

    useEffect(() => {
        if (
            mode !== "battle" ||
            !onlineBattleSetup ||
            onlineBattleState.phase !== "finished"
        ) {
            return;
        }
        if (onlineBattleEndHandledRef.current) return;
        onlineBattleEndHandledRef.current = true;

        const room = onlineRoomRef.current;
        if (!room || room.role !== "owner") {
            stopOnlineBattle();
            return;
        }

        const nextRoom = {
            ...room,
            ownerReady: false,
            guestReady: false,
            ownerTeam: null,
            guestTeam: null,
        };
        updateOnlineRoom(nextRoom);
        void (async () => {
            try {
                await room.connection.send("battle-finished");
                await sendRoomStateRef.current(nextRoom);
            } catch (finishError) {
                setOnlineRoomError(
                    finishError instanceof Error
                        ? finishError.message
                        : "A batalha terminou, mas não foi possível notificar a sala."
                );
            } finally {
                stopOnlineBattle();
            }
        })();
    }, [mode, onlineBattleSetup, onlineBattleState.phase]);

    return {
        onlineRoom,
        onlineRoomRef,
        sceneRef,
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