import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabaseClient } from "./supabaseClient";
import { normalizeRoomCode } from "../session/roomIdentity";
import type { OnlineRoomPlayer, OnlineRoomMessage, OnlineRoomRole } from "../protocol/roomTypes";

interface RoomPresence extends OnlineRoomPlayer {
    joinedAt: string;
}

function extractPresencePlayers(channel: RealtimeChannel): OnlineRoomPlayer[] {
    const presence = channel.presenceState<RoomPresence>();
    return Object.values(presence)
        .flat()
        .filter((entry) => {
            if (!entry || typeof entry !== "object") return false;
            const record = entry as unknown as Record<string, unknown>;
            return (
                typeof record.id === "string" &&
                typeof record.name === "string" &&
                (record.role === "owner" || record.role === "guest")
            );
        })
        .map((entry) => {
            const record = entry as unknown as Record<string, unknown>;
            return {
                id: record.id as string,
                name: record.name as string,
                role: record.role as OnlineRoomRole,
            };
        });
}

export class SupabaseRoomConnection {
    private isClosed = false;

    private constructor(
        readonly code: string,
        readonly player: OnlineRoomPlayer,
        private readonly channel: RealtimeChannel
    ) {}

    static async join(
        code: string,
        player: OnlineRoomPlayer,
        onMessage: (message: OnlineRoomMessage) => void,
        onPresence: (players: OnlineRoomPlayer[]) => void
    ): Promise<SupabaseRoomConnection> {
        const normalizedCode = normalizeRoomCode(code);
        if (!normalizedCode) {
            throw new Error("Informe um código de sala válido.");
        }

        if (!player.id?.trim() || !player.name?.trim()) {
            throw new Error("Dados do jogador inválidos para entrar na sala.");
        }

        const client = getSupabaseClient();
        const channel = client.channel(`pokedex-arena-${normalizedCode}`, {
            config: {
                broadcast: { self: false },
                presence: { key: player.id },
                private: false,
            },
        });

        channel
            .on("broadcast", { event: "room-message" }, (event) => {
                const message = event.payload as OnlineRoomMessage | undefined;
                if (
                    message &&
                    typeof message.senderId === "string" &&
                    message.senderId !== player.id &&
                    typeof message.type === "string" &&
                    message.type.trim().length > 0
                ) {
                    onMessage(message);
                }
            })
            .on("presence", { event: "sync" }, () => {
                onPresence(extractPresencePlayers(channel));
            });

        const connection = new SupabaseRoomConnection(
            normalizedCode,
            player,
            channel
        );

        try {
            await new Promise<void>((resolve, reject) => {
                channel.subscribe((status, error) => {
                    if (status === "SUBSCRIBED") {
                        resolve();
                    } else if (
                        status === "CHANNEL_ERROR" ||
                        status === "TIMED_OUT" ||
                        status === "CLOSED"
                    ) {
                        reject(
                            error ??
                                new Error(`Não foi possível conectar à sala (${status}).`)
                        );
                    }
                });
            });

            const trackStatus = await channel.track({
                ...player,
                joinedAt: new Date().toISOString(),
            } satisfies RoomPresence);

            if (trackStatus !== "ok") {
                throw new Error("Não foi possível registrar sua presença na sala.");
            }
        } catch (error) {
            await client.removeChannel(channel);
            throw error;
        }

        return connection;
    }

    async send(type: string, payload?: unknown): Promise<void> {
        if (this.isClosed) {
            throw new Error("Não é possível enviar mensagens após sair da sala.");
        }

        const trimmedType = type.trim();
        if (!trimmedType) {
            throw new Error("O tipo da mensagem da sala não pode ser vazio.");
        }

        const status = await this.channel.send({
            type: "broadcast",
            event: "room-message",
            payload: {
                senderId: this.player.id,
                type: trimmedType,
                payload,
            } satisfies OnlineRoomMessage,
        });

        if (status !== "ok") {
            throw new Error(`Não foi possível enviar a mensagem da sala (${status}).`);
        }
    }

    presencePlayers(): OnlineRoomPlayer[] {
        if (this.isClosed) return [];
        return extractPresencePlayers(this.channel);
    }

    async close(): Promise<void> {
        if (this.isClosed) return;
        this.isClosed = true;

        const client = getSupabaseClient();
        await this.channel.untrack();
        const status = await client.removeChannel(this.channel);
        if (status !== "ok") {
            throw new Error(`Não foi possível sair da sala (${status}).`);
        }
    }
}