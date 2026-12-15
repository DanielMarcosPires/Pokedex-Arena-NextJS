import { battlePayload, type BattleSession, EMPTY_REQUEST, isBattleRequest, isSequence } from "./battleSession";
import type { Dispatch, SetStateAction } from "react";
import type { BattleCombatant } from "@/game/battle/BattleStats";
import type { BattleRuleset, SimulatorRequest } from "@/game/battle/pokemonShowdownSimulator";
import type {
    OnlineRoomMessage,
    OnlineRoomPlayer,
} from "@/game/online/supabaseRoom";
import { INITIAL_HUD, mergeHudState, type HudState } from "@/components/game/battle-hud/types";
import {
    getMinimumTeamSizeForFormat,
    isActiveRoomSession,
    isBattleParty,
    isValidBattleSetup,
    isOnlineRoomStateMessage,
    type ActiveOnlineRoomSession,
    type OnlineBattleSetup,
    type OnlineBattleSetupState,
    type OnlineRoomSession,
    type OnlineRoomStateMessage,
    type OpponentPresence,
    type ParticipantReadiness,
} from "../session/roomValidation";

interface CaughtError {
    message: string;
}

interface GuestReadyPayload {
    ready: boolean;
    name: string;
    party: BattleCombatant[];
}

export interface RoomMessageHandlers {
    getRoom: () => OnlineRoomSession;
    updateRoom: (
        updater:
            | OnlineRoomSession
            | ((cur: OnlineRoomSession) => OnlineRoomSession)
    ) => OnlineRoomSession;
    submitOpponentChoice: (choice: string, rqid: number) => boolean;
    battle: BattleSession;
    onBattleEnd: (aborted: boolean) => void;
    sendRoomState: (room?: OnlineRoomSession) => Promise<void>;
    onOpponentLeft: () => Promise<void>;
    onError: (msg: string) => void;
    setBattleRuleset: Dispatch<SetStateAction<BattleRuleset>>;
    setOnlineBattleSetup: Dispatch<SetStateAction<OnlineBattleSetupState>>;
    setOnlineBattleRequest: Dispatch<SetStateAction<SimulatorRequest>>;
    setOnlineBattleState: Dispatch<SetStateAction<HudState>>;
    setMode: Dispatch<SetStateAction<"setup" | "tower" | "battle" | "onlineBattle">>;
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

    if (
        message.type === "player-left" &&
        room.opponent.connected &&
        senderId === room.opponent.id
    ) {
        await h.onOpponentLeft();
        return;
    }

    const fromOwner = room.role === "guest" && senderId === room.ownerId;
    const fromGuest = room.role === "owner" && room.opponent.connected && senderId === room.opponent.id;
    const data = battlePayload(message);
    if ((!fromOwner && !fromGuest) || !data || !isSequence(data.battleId)) return;
    const { battleId, rqid } = data;
    const { battle } = h;

    // The owner waits for this acknowledgement before starting Showdown.
    // No module-global buffer or pre-start requests are needed.
    if (message.type === "battle-start" && fromOwner) {
        if (!battle.matches(battleId)) {
            const setup = data.setup as OnlineBattleSetup;
            if (!setup || !isValidBattleSetup(setup)) {
                h.onError("A configuração da batalha recebida é inválida.");
                return;
            }
            if (!battle.begin(battleId)) return;
            h.setOnlineBattleSetup({ ...setup, active: true, battleId });
            h.setOnlineBattleRequest(EMPTY_REQUEST);
            h.setOnlineBattleState(INITIAL_HUD);
            h.setMode("onlineBattle");
        }
        await battle.confirm(room.connection, "battle-start");
        return;
    }

    if (message.type === "battle-finished" || (message.type === "battle-aborted" && fromOwner)) {
        // Re-acknowledge a repeated close if its first reply was lost.
        if (battle.matches(battleId) || (!battle.id && battleId === battle.nextId - 1)) {
            const ack = room.connection.send("battle-ack", { battleId, event: message.type, rqid: 0 });
            if (battle.matches(battleId)) h.onBattleEnd(message.type === "battle-aborted");
            await ack;
        }
        return;
    }

    if (!battle.matches(battleId)) return;
    if (message.type === "battle-ack") {
        battle.acknowledge(data.event, rqid);
        return;
    }
    if (battle.closing) return;

    if (message.type === "opponent-choice" && fromGuest) {
        if (!isSequence(rqid) || typeof data.choice !== "string") return;
        if (h.submitOpponentChoice(data.choice, rqid)) {
            battle.acknowledge("opponent-request", rqid);
            await battle.confirm(room.connection, "opponent-choice", rqid);
        }
        return;
    }

    if (!fromOwner) return;
    if (message.type === "battle-result" && data.state && typeof data.state === "object" &&
        "phase" in data.state && data.state.phase === "finished" && isSequence(rqid)) {
        if (battle.acceptResult(rqid)) {
            h.setOnlineBattleRequest(EMPTY_REQUEST);
            h.setOnlineBattleState(cur => mergeHudState(cur, data.state));
        }
        await battle.confirm(room.connection, "battle-result", rqid);
        return;
    }
    if ((message.type === "battle-state" || message.type === "opponent-request") &&
        data.state && typeof data.state === "object" && battle.acceptState(data.sequence)) {
        h.setOnlineBattleState(cur => mergeHudState(cur, data.state));
    }

    if (message.type === "opponent-request" && isBattleRequest(data.request) &&
        data.request.rqid === rqid) {
        if (battle.acceptRequest(rqid)) {
            h.setOnlineBattleRequest(data.request.wait ? { ...EMPTY_REQUEST, rqid, wait: true } : data.request);
        }
        await battle.confirm(room.connection, "opponent-request", rqid);
    }
}
