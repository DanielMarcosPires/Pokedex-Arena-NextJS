export type OnlineRoomRole = "owner" | "guest";

export interface OnlineRoomPlayer {
    id: string;
    name: string;
    role: OnlineRoomRole;
}

export interface OnlineRoomMessage {
    senderId: string;
    type: string;
    payload: unknown;
}


export const ROOM_MESSAGE_TYPES = [
    "request-room-state", "room-state", "guest-ready", "battle-start",
    "battle-ack", "battle-result", "opponent-request", "opponent-choice", "battle-state", "battle-finished", "battle-aborted", "player-left",
] as const;

export type RoomMessageType = (typeof ROOM_MESSAGE_TYPES)[number];

export function isOnlineRoomMessage(value: unknown): value is OnlineRoomMessage {
    if (!value || typeof value !== "object") return false;
    const message = value as Partial<OnlineRoomMessage>;
    return typeof message.senderId === "string" && message.senderId.trim().length > 0 &&
        typeof message.type === "string" && ROOM_MESSAGE_TYPES.some(type => type === message.type);
}
