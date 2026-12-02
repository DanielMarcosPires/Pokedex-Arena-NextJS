"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Engine } from "@/game/engine/core/Engine";
import { toBattleCombatant } from "@/game/battle/BattleAdapter";
import type { BattleCombatant } from "@/game/battle/BattleStats";
import {
    isSpeciesAvailableForGeneration,
    filterLearnableMovesForGeneration,
    type BattleRuleset,
    type SimulatorRequest,
} from "@/game/battle/pokemonShowdownSimulator";
import { ObjectPokemon } from "@/game/pokemon/objectPokemon";
import { BattleScene } from "@/game/scenes/BattleScene";
import { TowerBoard } from "@/components/game/tower/TowerBoard";
import { createKantoTowerRun } from "@/game/tower/towerEngine";
import type { TowerRunState } from "@/game/tower/towerTypes";
import { INITIAL_HUD, mergeHudState, type HudState } from "./battle-hud/types";
import { BattleCenterStage } from "./battle-hud/BattleCenterStage";
import { SwitchPokemonModal } from "./battle-hud/SwitchPokemonModal";
import { TeamBuilderPanel } from "./team-builder/TeamBuilderPanel";
import { OnlineRoomPanel } from "./online/OnlineRoomPanel";
import { OnlineBattleView } from "./online/OnlineBattleView";
import { extractAvailableMoves } from "./team-builder/PokemonActionModal";
import type { SelectablePokemon } from "./team-builder/PartySlotsPreview";
import type { PokemonMoveOption } from "./team-builder/PokemonActionModal";
import {
    applyChosenMovesToCombatant,
    areAllFainted,
    buildPlayerSwitchMembers,
    MAX_TEAM_SIZE,
    type TowerBattleOverride,
} from "./game-canvas/gameCanvasHelpers";
import {
    createPlayerId,
    createRoomCode,
    normalizeRoomCode,
    SupabaseRoomConnection,
    type OnlineRoomMessage,
    type OnlineRoomPlayer,
    type OnlineRoomRole,
} from "@/game/online/supabaseRoom";

interface OnlineRoomSession {
    connection: SupabaseRoomConnection;
    code: string;
    role: OnlineRoomRole;
    playerId: string;
    playerName: string;
    ownerId: string;
    ownerName: string;
    opponentId: string | null;
    opponentName: string | null;
    opponentConnected: boolean;
    ownerReady: boolean;
    guestReady: boolean;
    ownerTeam: BattleCombatant[] | null;
    guestTeam: BattleCombatant[] | null;
    settings: BattleRuleset;
}

interface OnlineBattleSetup {
    ownerParty: BattleCombatant[];
    guestParty: BattleCombatant[];
    ruleset: BattleRuleset;
}

interface OnlineRoomStateMessage {
    ownerId: string;
    ownerName: string;
    guestName: string | null;
    ownerReady: boolean;
    guestReady: boolean;
    settings: BattleRuleset;
}

function isBattleRuleset(value: unknown): value is BattleRuleset {
    if (!value || typeof value !== "object") return false;
    const settings = value as Partial<BattleRuleset>;
    return (
        Number.isInteger(settings.generation) &&
        Number(settings.generation) >= 1 &&
        Number(settings.generation) <= 9 &&
        (settings.format === "singles" || settings.format === "doubles") &&
        (settings.level === undefined ||
            (Number.isInteger(settings.level) &&
                Number(settings.level) >= 1 &&
                Number(settings.level) <= 100))
    );
}

function isOnlineRoomStateMessage(value: unknown): value is OnlineRoomStateMessage {
    if (!value || typeof value !== "object") return false;
    const data = value as Partial<OnlineRoomStateMessage>;
    const settings = data.settings;
    return (
        typeof data.ownerId === "string" &&
        typeof data.ownerName === "string" &&
        (data.guestName === null || typeof data.guestName === "string") &&
        typeof data.ownerReady === "boolean" &&
        typeof data.guestReady === "boolean" &&
        isBattleRuleset(settings)
    );
}

function isBattleParty(value: unknown): value is BattleCombatant[] {
    if (!Array.isArray(value) || value.length === 0 || value.length > MAX_TEAM_SIZE) {
        return false;
    }

    return value.every((entry: unknown) => {
        if (!entry || typeof entry !== "object") return false;
        const member = entry as Partial<BattleCombatant>;
        return (
            typeof member.name === "string" &&
            typeof member.spriteUrl === "string" &&
            Array.isArray(member.types) &&
            member.types.every((type: unknown) => typeof type === "string") &&
            Array.isArray(member.moves) &&
            member.moves.length <= 4 &&
            member.moves.every(
                (move: unknown) =>
                    !!move &&
                    typeof move === "object" &&
                    "id" in move &&
                    typeof move.id === "string" &&
                    "name" in move &&
                    typeof move.name === "string"
            ) &&
            typeof member.maxHp === "number" &&
            Number.isFinite(member.maxHp) &&
            member.maxHp > 0 &&
            typeof member.currentHp === "number" &&
            Number.isFinite(member.currentHp)
        );
    });
}

export function GameCanvas() {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const sceneRef = useRef<BattleScene | null>(null);
    const engineRef = useRef<Engine | null>(null);
    const towerVictoryHandledRef = useRef(false);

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
    const [startingBattle, setStartingBattle] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [hud, setHud] = useState<HudState>(INITIAL_HUD);
    const [isManualSwitchModalOpen, setIsManualSwitchModalOpen] = useState(false);
    const [onlineRoom, setOnlineRoom] = useState<OnlineRoomSession | null>(null);
    const onlineRoomRef = useRef<OnlineRoomSession | null>(null);
    const [onlineRoomError, setOnlineRoomError] = useState<string | null>(null);
    const [roomBusy, setRoomBusy] = useState(false);
    const [onlineBattleSetup, setOnlineBattleSetup] = useState<OnlineBattleSetup | null>(null);
    const [onlineBattleRequest, setOnlineBattleRequest] = useState<SimulatorRequest | null>(null);
    const [onlineBattleState, setOnlineBattleState] = useState<HudState>(INITIAL_HUD);
    const autoJoinHandledRef = useRef(false);
    const connectToRoomRef = useRef<(code: string, role: OnlineRoomRole, name: string) => Promise<void>>(
        async () => {}
    );
    const sendRoomStateRef = useRef<(room?: OnlineRoomSession | null) => Promise<void>>(
        async () => {}
    );
    const onlineBattleEndHandledRef = useRef(false);
    const lastRoomStateSentAtRef = useRef(0);

    const availablePool = useMemo(
        () =>
            pool.filter((pokemon) =>
                isSpeciesAvailableForGeneration(
                    battleRuleset.generation,
                    pokemon.name
                )
            ),
        [pool, battleRuleset.generation]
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
        sceneRef.current = null;
        engineRef.current?.stop();
        engineRef.current = null;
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
                message.senderId !== room.opponentId ||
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
                guestReady: data.ready,
                guestTeam: data.ready ? data.party as BattleCombatant[] : null,
                opponentName: typeof data.name === "string" ? data.name : room.opponentName,
            };
            updateOnlineRoom(nextRoom);
            await sendRoomStateRef.current(nextRoom);
            return;
        }

        if (message.type === "battle-start" && room.role === "guest") {
            if (message.senderId !== room.ownerId || !message.payload) return;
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
            if (message.senderId === room.ownerId && message.payload) {
                setOnlineBattleRequest(message.payload as SimulatorRequest);
            }
            return;
        }

        if (message.type === "opponent-choice" && room.role === "owner") {
            const data = message.payload as { choice?: unknown } | null;
            if (
                message.senderId === room.opponentId &&
                typeof data?.choice === "string"
            ) {
                sceneRef.current?.submitRemoteOpponentChoice(data.choice);
            }
            return;
        }

        if (message.type === "battle-state" && room.role === "guest") {
            if (message.senderId !== room.ownerId || !message.payload) return;
            setOnlineBattleState((current) => mergeHudState(current, message.payload));
            if (
                typeof message.payload === "object" &&
                message.payload !== null &&
                "phase" in message.payload &&
                message.payload.phase === "finished"
            ) {
                setMode("setup");
                setOnlineBattleRequest(null);
                setOnlineBattleSetup(null);
            }
            return;
        }

        if (message.type === "battle-finished" && room.role === "guest") {
            if (message.senderId !== room.ownerId) return;
            setMode("setup");
            setOnlineBattleRequest(null);
            setOnlineBattleSetup(null);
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
                opponentId: role === "owner" ? null : owner?.id ?? null,
                opponentName: role === "owner" ? null : owner?.name ?? null,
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
                const nextRoom = room.role === "owner"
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
            setOnlineRoomError("Os dois jogadores precisam estar conectados e confirmar seus times.");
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

        loadPool();

        return () => {
            cancelled = true;
            sceneRef.current = null;
            engineRef.current?.stop();
            engineRef.current = null;
        };
    }, []);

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
                        if (
                            onlineBattleSetup &&
                            room?.role === "owner" &&
                            Date.now() - lastRoomStateSentAtRef.current >= 120
                        ) {
                            lastRoomStateSentAtRef.current = Date.now();
                            void room.connection.send("battle-state", payload).catch(
                                (sendError: unknown) =>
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
                    void room.connection.send("opponent-request", payload).catch(
                        (sendError: unknown) =>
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
                                .then(() => sendRoomStateRef.current(nextRoom))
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

        startBattleEngine();

        return () => {
            cancelled = true;
            sceneRef.current = null;
            engineRef.current?.stop();
            engineRef.current = null;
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
        sceneRef.current = null;
        engineRef.current?.stop();
        engineRef.current = null;
        setMode("tower");

        onWin(partySnapshot, isPlayerVictory);
    }, [mode, hud, towerBattle]);

    useEffect(() => {
        if (
            mode !== "battle" ||
            !onlineBattleSetup ||
            hud.phase !== "finished" ||
            onlineBattleEndHandledRef.current
        ) {
            return;
        }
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
    }, [mode, hud.phase, onlineBattleSetup]);

    const switchMembers = useMemo(
        () => buildPlayerSwitchMembers(hud.playerParty, playerTeam),
        [hud.playerParty, playerTeam]
    );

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

    function handleAddPokemon(
        target: "player" | "enemy",
        pokemon: SelectablePokemon,
        selectedMoves: PokemonMoveOption[] = []
    ) {
        const currentTeam = target === "player" ? playerTeam : enemyTeam;
        if (currentTeam.length >= MAX_TEAM_SIZE) return;
        invalidateOnlineRoomReady(target);

        const teamSetter = target === "player" ? setPlayerTeam : setEnemyTeam;
        const movesSetter = target === "player" ? setPlayerMovesBySlot : setEnemyMovesBySlot;

        teamSetter((prev) => (prev.length >= MAX_TEAM_SIZE ? prev : [...prev, pokemon]));
        movesSetter((prev) =>
            prev.length >= MAX_TEAM_SIZE ? prev : [...prev, selectedMoves.slice(0, 4)]
        );
    }

    function handleRemovePokemon(target: "player" | "enemy", index: number) {
        invalidateOnlineRoomReady(target);
        const teamSetter = target === "player" ? setPlayerTeam : setEnemyTeam;
        const movesSetter = target === "player" ? setPlayerMovesBySlot : setEnemyMovesBySlot;

        teamSetter((prev) => prev.filter((_, idx) => idx !== index));
        movesSetter((prev) => prev.filter((_, idx) => idx !== index));
    }

    function handleUpdateMoves(
        target: "player" | "enemy",
        index: number,
        moves: PokemonMoveOption[]
    ) {
        invalidateOnlineRoomReady(target);
        const movesSetter = target === "player" ? setPlayerMovesBySlot : setEnemyMovesBySlot;
        movesSetter((prev) => {
            const next = [...prev];
            next[index] = moves.slice(0, 4);
            return next;
        });
    }

    async function handleRandomizeOne(target: "player" | "enemy") {
        if (availablePool.length === 0) return;

        const currentTeam = target === "player" ? playerTeam : enemyTeam;
        if (currentTeam.length >= MAX_TEAM_SIZE) return;

        const randomIndex = Math.floor(Math.random() * availablePool.length);
        const chosenPoke = availablePool[randomIndex];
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
        if (selectedMoves.length === 0) {
            setError(`Não há golpes válidos para ${chosenPoke.name} nesta geração.`);
            return;
        }

        invalidateOnlineRoomReady(target);
        const teamSetter = target === "player" ? setPlayerTeam : setEnemyTeam;
        const movesSetter = target === "player" ? setPlayerMovesBySlot : setEnemyMovesBySlot;

        teamSetter((prev) => (prev.length >= MAX_TEAM_SIZE ? prev : [...prev, chosenPoke]));
        movesSetter((prev) =>
            prev.length >= MAX_TEAM_SIZE
                ? prev
                : [...prev, selectedMoves.slice(0, 4)]
        );
    }

    function handleClearTeam(target: "player" | "enemy") {
        invalidateOnlineRoomReady(target);
        const teamSetter = target === "player" ? setPlayerTeam : setEnemyTeam;
        const movesSetter = target === "player" ? setPlayerMovesBySlot : setEnemyMovesBySlot;

        teamSetter([]);
        movesSetter([]);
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
        sceneRef.current = null;
        engineRef.current?.stop();
        engineRef.current = null;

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
                                        format:
                                            generation < 3
                                                ? "singles"
                                                : current.format,
                                    };
                                })
                            }
                            className="rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                        >
                            {Array.from({ length: 9 }, (_, index) => index + 1).map(
                                (generation) => (
                                    <option key={generation} value={generation}>
                                        Geração {generation}
                                    </option>
                                )
                            )}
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
                                        event.target.value === "doubles"
                                            ? "doubles"
                                            : "singles",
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
                    onSettingsChange={(settings) => {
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
                    }}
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
        return (
            <OnlineBattleView
                battleState={onlineBattleState}
                request={onlineBattleRequest}
                ownerParty={onlineBattleSetup.ownerParty}
                guestParty={onlineBattleSetup.guestParty}
                ruleset={onlineBattleSetup.ruleset}
                onSubmitChoice={async (choice) => {
                    const room = onlineRoomRef.current;
                    if (!room || room.role !== "guest") {
                        throw new Error("A conexão com a sala foi encerrada.");
                    }
                    await room.connection.send("opponent-choice", { choice });
                } }
                onLeave={() => {
                    void leaveOnlineRoom();
                } } playerName={"Player 1"} opponentName={"Player 2"}            />
        );
    }

    const isSwitching = hud.turnPhase === "final" && hud.phase === "switching";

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
                <p role="alert" className="rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-sm text-red-200">
                    {onlineRoomError}
                </p>
            )}
            
            <BattleCenterStage
                canvasRef={canvasRef}
                loading={startingBattle}
            />

            <SwitchPokemonModal
                isOpen={isSwitching || isManualSwitchModalOpen}
                members={switchMembers}
                forced={isSwitching}
                onClose={() => {
                    if (!isSwitching) {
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