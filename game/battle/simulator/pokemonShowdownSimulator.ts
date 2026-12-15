import { BattleStreams, RandomPlayerAI } from "@pkmn/sim";
import type { BattleCombatant } from "../BattleStats";
import {
    buildStartCommand,
    normalizeBattleLevel,
    resolveBattleFormatId,
    toPokemonSet,
    validatePartyCounts,
} from "./pokemonShowdownTeamBuilder";

export {
    filterLearnableMovesForGeneration,
    getBattleMoveForGeneration,
    getPokemonTypesForGeneration,
    isSpeciesAvailableForGeneration,
    toMoveId,
    type SimulatorRequestedMove,
} from "./pokemonShowdownDex";

export type BattleFormat = "singles" | "doubles";

export interface BattleRuleset {
    generation: number;
    format: BattleFormat;
    level: number;
}

export interface SimulatorRequest {
    wait?: boolean;
    phase?: string;
    prompt?: string;
    availableActions?: unknown[];
    active: Array<{
        trapped?: boolean;
        moves: Array<{
            move: string;
            id: string;
            pp: number;
            maxpp: number;
            target: string;
            disabled: boolean;
        }>;
        canTerastallize: string;
    }>;
    forceSwitch: boolean[];
    teamPreview: boolean;
    rqid: number;
    side: {
        pokemon: Array<{
            ident: string;
            details: string;
            condition: string;
            active: boolean;
        }>;
    };
}

export interface PokemonShowdownSimulatorCallbacks {
    onRequest: (request: SimulatorRequest) => void;
    onOpponentRequest: (request: SimulatorRequest) => void;
    onProtocol: (chunk: string) => void;
    onError: (error: Error, side?: "player" | "opponent") => void;
}

function readRequest(chunk: string): SimulatorRequest | undefined {
    const requestLine = chunk
        .split("\n")
        .find((line) => line.startsWith("|request|"));
    if (!requestLine) return undefined;

    const payload = requestLine.slice("|request|".length);
    if (!payload || payload === "null") return undefined;

    try {
        const request: unknown = JSON.parse(payload);
        if (!request || typeof request !== "object") return undefined;
        return request as SimulatorRequest;
    } catch {
        return undefined;
    }
}

function readProtocolError(chunk: string): Error | undefined {
    const errorLine = chunk
        .split("\n")
        .find((line) => line.startsWith("|error|"));
    if (!errorLine) return undefined;

    return new Error(errorLine.slice("|error|".length).trim());
}

export class PokemonShowdownSimulator {
    private battleStream?: InstanceType<typeof BattleStreams.BattleStream>;
    private playerStreams?: ReturnType<typeof BattleStreams.getPlayerStreams>;
    private session = 0;
    private callbacks?: PokemonShowdownSimulatorCallbacks;

    async start(
        ruleset: BattleRuleset,
        playerParty: BattleCombatant[],
        enemyParty: BattleCombatant[],
        callbacks: PokemonShowdownSimulatorCallbacks,
        names: { player?: string; enemy?: string },
        options: { opponentControl?: "ai" | "remote" }
    ): Promise<void> {
        this.stop();
        const session = this.session;

        const formatId = resolveBattleFormatId(ruleset);
        validatePartyCounts(ruleset, playerParty, enemyParty);

        const level = normalizeBattleLevel(ruleset.level);
        const [playerTeam, enemyTeam] = await Promise.all([
            Promise.all(
                playerParty.map((member, index) =>
                    toPokemonSet(member, ruleset.generation, level, index)
                )
            ),
            Promise.all(
                enemyParty.map((member, index) =>
                    toPokemonSet(member, ruleset.generation, level, index)
                )
            ),
        ]);

        if (session !== this.session) return;
        this.callbacks = callbacks;
        const stream = new BattleStreams.BattleStream({ keepAlive: true });
        const streams = BattleStreams.getPlayerStreams(stream);
        this.battleStream = stream;
        this.playerStreams = streams;

        void this.consume(streams.p1, "player");
        this.setupOpponentSide(streams, options?.opponentControl, callbacks);

        const startCommand = buildStartCommand(formatId, playerTeam, enemyTeam, names);
        try {
            await streams.omniscient.write(startCommand);
        } catch (error) {
            if (session !== this.session) return;
            this.stop();
            throw error;
        }
    }

    async choose(choice: string): Promise<void> {
        if (!this.playerStreams) {
            throw new Error("A batalha ainda não foi iniciada.");
        }
        await this.playerStreams.p1.write(choice);
    }

    async chooseOpponent(choice: string): Promise<void> {
        if (!this.playerStreams) {
            throw new Error("A batalha ainda não foi iniciada.");
        }
        await this.playerStreams.p2.write(choice);
    }

    stop(): void {
        this.session++;
        const stream = this.battleStream;
        this.callbacks = undefined;
        this.playerStreams = undefined;
        this.battleStream = undefined;
        stream?.destroy();
    }

    private setupOpponentSide(
        streams: ReturnType<typeof BattleStreams.getPlayerStreams>,
        opponentControl: "ai" | "remote" | undefined,
        callbacks: PokemonShowdownSimulatorCallbacks
    ): void {
        if (opponentControl === "remote") {
            if (!callbacks.onOpponentRequest) {
                this.stop();
                throw new Error("O controle remoto precisa receber os pedidos do oponente.");
            }
            void this.consume(streams.p2, "opponent");
            return;
        }

        const session = this.session;
        const enemyAI = new RandomPlayerAI(streams.p2);
        void enemyAI.start().catch((error: unknown) => {
            if (session !== this.session || !this.callbacks) return;
            this.callbacks.onError(
                error instanceof Error ? error : new Error(String(error))
            );
        });
    }

    private async consume(
        stream: AsyncIterable<string>,
        side: "player" | "opponent"
    ): Promise<void> {
        const session = this.session;
        try {
            for await (const chunk of stream) {
                const callbacks = this.callbacks;
                if (session !== this.session || !callbacks) return;

                if (side === "player") callbacks.onProtocol(chunk);
                const request = readRequest(chunk);
                const protocolError = readProtocolError(chunk);
                if (protocolError) callbacks.onError(protocolError, side);
                if (request) {
                    if (side === "player") {
                        callbacks.onRequest(request);
                    } else {
                        callbacks.onOpponentRequest?.(request);
                    }
                }
            }
        } catch (error) {
            if (session !== this.session) return;
            this.callbacks?.onError(
                error instanceof Error ? error : new Error(String(error))
            );
        }
    }
}