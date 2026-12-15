import type { SimulatorRequest } from "../../battle/simulator/pokemonShowdownSimulator";
import type { OnlineRoomMessage } from "./roomTypes";

export type ConfirmedEvent = "battle-start" | "battle-result" | "opponent-request" | "opponent-choice" | "battle-finished" | "battle-aborted";
type Transport = { send(type: string, payload: unknown): Promise<void> };

interface Delivery {
    event: ConfirmedEvent;
    rqid: number;
    complete: (error?: Error) => void;
}

export function isSequence(value: unknown): value is number {
    return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export function isBattleRequest(value: unknown): value is SimulatorRequest {
    if (!value || typeof value !== "object") return false;
    const request = value as Partial<SimulatorRequest>;
    if (!isSequence(request.rqid)) return false;
    if (request.wait === true) return true;
    if (request.forceSwitch !== undefined &&
        (!Array.isArray(request.forceSwitch) || !request.forceSwitch.every(flag => typeof flag === "boolean"))) {
        return false;
    }
    const party = request.side?.pokemon;
    if (!Array.isArray(party) || !party.length || !party.every(p =>
        p && typeof p.ident === "string" && typeof p.details === "string" &&
        typeof p.condition === "string" && typeof p.active === "boolean"
    )) return false;
    if (request.teamPreview === true) return true;
    if (request.forceSwitch?.some(Boolean)) return true;
    return Array.isArray(request.active) && request.active.length > 0 &&
        request.active.every(slot => slot == null || (Array.isArray(slot.moves) &&
            slot.moves.every(move => move && typeof move.move === "string")));
}

export const EMPTY_REQUEST: SimulatorRequest = {
    active: [], forceSwitch: [], teamPreview: false, rqid: 0, side: { pokemon: [] },
};

// One instance per connected room. IDs increase across rematches, while
// request and display sequences restart with each new battle.
export class BattleSession {
    private lastId = 0;
    private activeId = 0;
    private requestId = 0;
    private stateSequence = 0;
    private finished = false;
    private delivery?: Delivery;
    private readonly retryMs: number;

    constructor(retryMs = 2000) {
        this.retryMs = retryMs;
    }

    get id() { return this.activeId; }
    get closing() {
        return this.delivery?.event === "battle-finished" || this.delivery?.event === "battle-aborted";
    }
    get nextId() { return this.lastId + 1; }

    begin(id: number): boolean {
        if (!isSequence(id) || id <= this.lastId || this.activeId) return false;
        this.lastId = this.activeId = id;
        return true;
    }

    end(): void {
        this.delivery?.complete();
        this.finished = false;
        this.activeId = this.stateSequence = this.requestId = 0;
    }

    reset(): void {
        this.end();
        this.lastId = 0;
    }

    matches(id: unknown): boolean {
        return this.activeId !== 0 && id === this.activeId;
    }

    acceptState(sequence: unknown): boolean {
        if (this.finished || !this.activeId || !isSequence(sequence) || sequence <= this.stateSequence) return false;
        this.stateSequence = sequence;
        return true;
    }

    acceptResult(sequence: number): boolean {
        if (!this.acceptState(sequence)) return false;
        this.finished = true;
        if (this.delivery?.event === "opponent-choice") this.delivery.complete();
        return true;
    }

    acceptRequest(rqid: number): boolean {
        if (this.finished || !this.activeId || !isSequence(rqid) || rqid <= this.requestId) return false;
        // A new request supersedes any outstanding choice, including retries.
        if (this.delivery?.event === "opponent-choice") this.delivery.complete();
        this.requestId = rqid;
        return true;
    }

    acknowledge(event: unknown, rqid: unknown): void {
        if (this.delivery && this.delivery.event === event && this.delivery.rqid === rqid) {
            this.delivery.complete();
        }
    }

    async confirm(connection: Transport, event: ConfirmedEvent, rqid = 0): Promise<void> {
        await connection.send("battle-ack", { battleId: this.id, event, rqid });
    }

    // Only one turn decision can be outstanding on either side. A successful
    // broadcast alone says nothing about receipt by the other browser.
    deliver(connection: Transport, event: ConfirmedEvent, payload: object = {}, rqid = 0): Promise<void> {
        if (this.closing || !this.activeId || (event === "opponent-choice" && (this.finished || this.requestId !== rqid))) {
            return Promise.reject(new Error("Este turno já terminou."));
        }
        this.delivery?.complete();
        const packet = { ...payload, battleId: this.id, rqid };
        return new Promise<void>((resolve, reject) => {
            let timer: ReturnType<typeof setTimeout>;
            let attempts = 0;
            const delivery: Delivery = {
                event, rqid,
                complete: error => {
                    if (this.delivery !== delivery) return;
                    clearTimeout(timer);
                    this.delivery = undefined;
                    if (error) reject(error);
                    else resolve();
                },
            };
            this.delivery = delivery;
            const attempt = () => {
                attempts++;
                // A slow/backgrounded guest should not lose an active battle.
                // New requests, a return to the room and disconnect all cancel this timer.
                const persistent = event === "opponent-request" || event === "battle-result";
                if (!persistent && attempts > 3) {
                    delivery.complete(new Error("O outro jogador não confirmou a mensagem. Tente novamente."));
                    return;
                }
                timer = setTimeout(attempt, attempts > 3 ? this.retryMs * 5 : this.retryMs);
                void connection.send(event, packet).catch(() => {
                    // Retry on the same timer used for a missing acknowledgement.
                });
            };
            attempt();
        });
    }
}

export function battlePayload(message: OnlineRoomMessage): Record<string, unknown> | undefined {
    if (!message.payload || typeof message.payload !== "object") return;
    return message.payload as Record<string, unknown>;
}
