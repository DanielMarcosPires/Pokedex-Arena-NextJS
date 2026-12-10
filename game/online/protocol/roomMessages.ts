import type { Dispatch, SetStateAction } from "react";
import type { BattleCombatant } from "@/game/battle/BattleStats";
import type { BattleRuleset, SimulatorRequest } from "@/game/battle/pokemonShowdownSimulator";
import type { BattleScene } from "@/game/scenes/BattleScene";
import type {
    OnlineRoomMessage,
    OnlineRoomPlayer,
} from "@/game/online/supabaseRoom";
import { INITIAL_HUD, mergeHudState, type HudState } from "@/components/game/battle-hud/types";
import {
    getMinimumTeamSizeForFormat,
    isActiveRoomSession,
    isBattleParty,
    isBattleRuleset,
    isOnlineRoomStateMessage,
    type ActiveOnlineRoomSession,
    type BattlePayloadEntry,
    type OnlineBattleSetup,
    type OnlineBattleSetupState,
    type OnlineRoomSession,
    type OnlineRoomStateMessage,
    type OpponentPresence,
    type ParticipantReadiness,
} from "../session/roomValidation";
import type { SceneState } from "@/components/game/game-canvas/useOnlineRoomSession";

interface CaughtError {
    message: string;
}

interface GuestReadyPayload {
    ready: boolean;
    name: string;
    party: BattleCombatant[];
}

interface OpponentChoicePayload {
    rqid: number;
    choice: string;
}

export interface RoomMessageHandlers {
    getRoom: () => OnlineRoomSession;
    updateRoom: (
        updater:
            | OnlineRoomSession
            | ((cur: OnlineRoomSession) => OnlineRoomSession)
    ) => OnlineRoomSession;
    getSceneState: () => SceneState;
    setActiveScene: (scene: BattleScene) => void;
    clearActiveScene: () => void;
    getPendingGuestChoice: () => string;
    setPendingGuestChoice: (choice: string) => void;
    sendRoomState: (room?: OnlineRoomSession) => Promise<void>;
    onOpponentLeft: () => Promise<void>;
    onError: (msg: string) => void;
    setBattleRuleset: Dispatch<SetStateAction<BattleRuleset>>;
    setOnlineBattleSetup: Dispatch<SetStateAction<OnlineBattleSetupState>>;
    setOnlineBattleRequest: Dispatch<SetStateAction<SimulatorRequest>>;
    setOnlineBattleState: Dispatch<SetStateAction<HudState>>;
    setMode: Dispatch<SetStateAction<"setup" | "tower" | "battle" | "onlineBattle">>;
    resetEndFlag: () => void;
}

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

let bufferedOpponentRequest: SimulatorRequest = EMPTY_SIMULATOR_REQUEST;

function hasBufferedRequest(req: SimulatorRequest): boolean {
    return (
        req.phase.trim().length > 0 ||
        req.prompt.trim().length > 0 ||
        req.availableActions.length > 0
    );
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

export function clearBufferedOpponentRequest(): void {
    bufferedOpponentRequest = EMPTY_SIMULATOR_REQUEST;
}

export function applyRoomPresence(
    players: OnlineRoomPlayer[],
    h: Pick<
        RoomMessageHandlers,
        "getRoom" | "updateRoom" | "sendRoomState" | "onOpponentLeft" | "onError"
    >
): void {
    const room = h.getRoom();
    if (!isActiveRoomSession(room)) return;

    const opponents: OnlineRoomPlayer[] = [];
    for (let i = 0; i < players.length; i += 1) {
        const player = players[i];
        if (player.role !== room.role) {
            opponents.push(player);
        }
    }

    const nextOpponent: OpponentPresence =
        opponents.length > 0
            ? {
                  connected: true,
                  id: opponents[0].id,
                  name: opponents[0].name,
              }
            : { connected: false };

    const nextRoom: ActiveOnlineRoomSession = {
        ...room,
        opponent: nextOpponent,
    };
    h.updateRoom(nextRoom);

    if (room.opponent.connected && !nextOpponent.connected) {
        bufferedOpponentRequest = EMPTY_SIMULATOR_REQUEST;
        void h.onOpponentLeft();
        return;
    }

    if (room.role === "owner" && nextOpponent.connected) {
        void h.sendRoomState(nextRoom).catch((err) =>
            h.onError(
                formatErrorMessage(
                    err,
                    "Não foi possível atualizar a sala."
                )
            )
        );
    }
}

export async function dispatchRoomMessage(
    message: OnlineRoomMessage,
    h: RoomMessageHandlers
): Promise<void> {
    const room = h.getRoom();
    if (!isActiveRoomSession(room)) return;

    const senderId = typeof message.senderId === "string" ? message.senderId : "";

    if (message.type === "request-room-state" && room.role === "owner") {
        await h.sendRoomState(room);
        return;
    }

    if (message.type === "room-state" && room.role === "guest") {
        if (room.ownerId.length > 0 && senderId !== room.ownerId) return;
        const rawState = message.payload as OnlineRoomStateMessage;
        if (!rawState || !isOnlineRoomStateMessage(rawState)) {
            h.onError("A configuração recebida da sala é inválida.");
            return;
        }

        const nextOwnerState: ParticipantReadiness =
            rawState.ownerReady && room.ownerState.ready
                ? { ready: true, team: room.ownerState.team }
                : rawState.ownerReady
                  ? { ready: true, team: [] }
                  : { ready: false };

        const nextGuestState: ParticipantReadiness =
            rawState.guestReady && room.guestState.ready
                ? { ready: true, team: room.guestState.team }
                : rawState.guestReady
                  ? { ready: true, team: [] }
                  : { ready: false };

        h.updateRoom({
            ...room,
            ownerId: rawState.ownerId,
            ownerName: rawState.ownerName,
            ownerState: nextOwnerState,
            guestState: nextGuestState,
            settings: rawState.settings,
        });
        h.setBattleRuleset(rawState.settings);
        return;
    }

    if (message.type === "guest-ready" && room.role === "owner") {
        const data = message.payload as GuestReadyPayload;
        const validSender =
            !room.opponent.connected || senderId === room.opponent.id;
        if (!validSender || !data || typeof data.ready !== "boolean") return;
        if (data.ready && !isBattleParty(data.party)) return;

        const minSize = getMinimumTeamSizeForFormat(room.settings.format);
        if (data.ready && Array.isArray(data.party) && data.party.length < minSize) {
            h.onError("O time do convidado não atende ao formato da sala.");
            return;
        }

        const opponentName =
            typeof data.name === "string" && data.name.trim().length > 0
                ? data.name
                : room.opponent.connected
                  ? room.opponent.name
                  : "Convidado";

        const nextGuestState: ParticipantReadiness = data.ready
            ? { ready: true, team: data.party }
            : { ready: false };

        const nextRoom: ActiveOnlineRoomSession = {
            ...room,
            opponent: {
                connected: true,
                id: senderId,
                name: opponentName,
            },
            guestState: nextGuestState,
        };
        h.updateRoom(nextRoom);
        await h.sendRoomState(nextRoom);
        return;
    }

    if (message.type === "battle-start" && room.role === "guest") {
        if (room.ownerId.length > 0 && senderId !== room.ownerId) return;
        const data = message.payload as OnlineBattleSetup;
        if (
            !data ||
            !isBattleParty(data.ownerParty) ||
            !isBattleParty(data.guestParty) ||
            !isBattleRuleset(data.ruleset)
        ) {
            h.onError("A configuração da batalha recebida é inválida.");
            return;
        }
        const minSize = getMinimumTeamSizeForFormat(data.ruleset.format);
        if (data.ownerParty.length < minSize || data.guestParty.length < minSize) {
            h.onError("A configuração da batalha recebida é inválida.");
            return;
        }
        h.setOnlineBattleSetup({
            active: true,
            ownerParty: data.ownerParty,
            guestParty: data.guestParty,
            ruleset: data.ruleset,
        });
        if (hasBufferedRequest(bufferedOpponentRequest)) {
            h.setOnlineBattleRequest(bufferedOpponentRequest);
            bufferedOpponentRequest = EMPTY_SIMULATOR_REQUEST;
        } else {
            h.setOnlineBattleRequest(EMPTY_SIMULATOR_REQUEST);
        }
        h.setOnlineBattleState(INITIAL_HUD);
        h.resetEndFlag();
        h.setMode("onlineBattle");
        return;
    }

    if (message.type === "opponent-request" && room.role === "guest") {
        const fromOwner = room.ownerId.length === 0 || senderId === room.ownerId;
        if (!fromOwner || !message.payload) return;
        if (room.ownerId.length === 0 && senderId.length > 0) {
            h.updateRoom((cur) =>
                isActiveRoomSession(cur) ? { ...cur, ownerId: senderId } : cur
            );
        }
        const req = message.payload as SimulatorRequest;
        bufferedOpponentRequest = req;
        h.setOnlineBattleRequest(req);
        return;
    }

    if (message.type === "opponent-choice" && room.role === "owner") {
        const data = message.payload as OpponentChoicePayload;
        const validSender = room.opponent.connected
            ? senderId === room.opponent.id
            : senderId.length > 0;
        if (!validSender || !data || typeof data.choice !== "string" || !Number.isSafeInteger(data.rqid) || data.rqid <= 0) return;

        if (!room.opponent.connected && senderId.length > 0) {
            h.updateRoom((cur) =>
                isActiveRoomSession(cur)
                    ? {
                          ...cur,
                          opponent: {
                              connected: true,
                              id: senderId,
                              name: "Convidado",
                          },
                      }
                    : cur
            );
        }

        const sceneState = h.getSceneState();
        if (sceneState.active) {
            h.setPendingGuestChoice("");
            sceneState.scene.submitRemoteOpponentChoice(data.choice, data.rqid);
        }
        return;
    }

    if (message.type === "battle-state" && room.role === "guest") {
        if (room.ownerId.length > 0 && senderId !== room.ownerId) return;
        if (!message.payload) return;
        const battlePayload = message.payload as BattlePayloadEntry;
        h.setOnlineBattleState((cur) => mergeHudState(cur, battlePayload));
        return;
    }

    if (message.type === "battle-aborted" && room.role === "guest") {
        if (room.ownerId.length > 0 && senderId !== room.ownerId) return;
        bufferedOpponentRequest = EMPTY_SIMULATOR_REQUEST;
        h.setOnlineBattleSetup({ active: false });
        h.setOnlineBattleRequest(EMPTY_SIMULATOR_REQUEST);
        h.setOnlineBattleState(INITIAL_HUD);
        h.onError("O anfitrião não conseguiu iniciar a batalha.");
        h.setMode("setup");
        return;
    }

    if (message.type === "battle-finished" && room.role === "guest") {
        if (room.ownerId.length > 0 && senderId !== room.ownerId) return;
        bufferedOpponentRequest = EMPTY_SIMULATOR_REQUEST;
        // The authoritative battle-state carries the final result.
        return;
    }

    if (
        message.type === "player-left" &&
        room.opponent.connected &&
        senderId === room.opponent.id
    ) {
        bufferedOpponentRequest = EMPTY_SIMULATOR_REQUEST;
        await h.onOpponentLeft();
    }
}