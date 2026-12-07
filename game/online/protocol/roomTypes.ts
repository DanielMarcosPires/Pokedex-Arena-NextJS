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

