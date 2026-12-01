import { createClient, type RealtimeChannel } from "@supabase/supabase-js";

export type OnlineRoomRole = "owner" | "guest";

export interface OnlineRoomPlayer {
    id: string;
    name: string;
    role: OnlineRoomRole;
}

export interface OnlineRoomMessage {
    senderId: string;
    type: string;
    payload?: unknown;
}

interface RoomPresence extends OnlineRoomPlayer {
    joinedAt: string;
}

let supabaseClient: ReturnType<typeof createClient> | null = null;

function getSupabaseClient(): ReturnType<typeof createClient> {
    if (supabaseClient) return supabaseClient;

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key =
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) {
        throw new Error(
            "Configure NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY para usar salas online."
        );
    }

    supabaseClient = createClient(url, key);
    return supabaseClient;
}

export function createRoomCode(): string {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const randomBytes = crypto.getRandomValues(new Uint8Array(8));
    return Array.from(randomBytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

export function normalizeRoomCode(code: string): string {
    return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}

export function createPlayerId(): string {
    return crypto.randomUUID();
}

export class SupabaseRoomConnection {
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
        const client = getSupabaseClient();
        const channel = client.channel(`pokedex-arena-${normalizeRoomCode(code)}`, {
            config: {
                broadcast: { self: false },
                presence: { key: player.id },
                private: false,
            },
        });

        channel
            .on("broadcast", { event: "room-message" }, (event) => {
                const message = event.payload as OnlineRoomMessage;
                if (
                    message &&
                    typeof message.senderId === "string" &&
                    message.senderId !== player.id &&
                    typeof message.type === "string"
                ) {
                    onMessage(message);
                }
            })
            .on("presence", { event: "sync" }, () => {
                const presence = channel.presenceState<RoomPresence>();
                const players = Object.values(presence)
                    .flat()
                    .filter(
                        (entry) =>
                            typeof entry.id === "string" &&
                            typeof entry.name === "string" &&
                            (entry.role === "owner" || entry.role === "guest")
                    )
                    .map(({ id, name, role }) => ({ id, name, role }));
                onPresence(players);
            });

        const connection = new SupabaseRoomConnection(
            normalizeRoomCode(code),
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
                            error ?? new Error(`Não foi possível conectar à sala (${status}).`)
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
        const status = await this.channel.send({
            type: "broadcast",
            event: "room-message",
            payload: { senderId: this.player.id, type, payload } satisfies OnlineRoomMessage,
        });
        if (status !== "ok") {
            throw new Error(`Não foi possível enviar a mensagem da sala (${status}).`);
        }
    }

    presencePlayers(): OnlineRoomPlayer[] {
        return Object.values(this.channel.presenceState<RoomPresence>())
            .flat()
            .filter(
                (entry) =>
                    typeof entry.id === "string" &&
                    typeof entry.name === "string" &&
                    (entry.role === "owner" || entry.role === "guest")
            )
            .map(({ id, name, role }) => ({ id, name, role }));
    }

    async close(): Promise<void> {
        const client = getSupabaseClient();
        await this.channel.untrack();
        const status = await client.removeChannel(this.channel);
        if (status !== "ok") {
            throw new Error(`Não foi possível sair da sala (${status}).`);
        }
    }
}
