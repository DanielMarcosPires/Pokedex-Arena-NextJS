import {
    BattleStreams,
    Dex,
    RandomPlayerAI,
    type PokemonSet,
} from "@pkmn/sim";
import type { BattleCombatant } from "./BattleStats";
import type { BattleMove, PokemonType } from "./effectiveness/getTypeEffectiveness";

export type BattleFormat = "singles" | "doubles";

export interface BattleRuleset {
    generation: number;
    format: BattleFormat;
    level?: number;
}

export interface SimulatorRequest {
    active?: Array<{
        moves?: Array<{
            move: string;
            id: string;
            pp: number;
            maxpp: number;
            target: string;
            disabled?: boolean;
        }>;
        canTerastallize?: string;
    }>;
    forceSwitch?: boolean[];
    teamPreview?: boolean;
    rqid?: number;
    side?: {
        pokemon?: Array<{
            ident: string;
            details: string;
            condition: string;
            active: boolean;
        }>;
    };
}

export interface SimulatorRequestedMove {
    move: string;
    id: string;
    pp: number;
    maxpp: number;
    target: string;
    disabled?: boolean;
}

export interface PokemonShowdownSimulatorCallbacks {
    onRequest: (request: SimulatorRequest) => void;
    onOpponentRequest?: (request: SimulatorRequest) => void;
    onProtocol: (chunk: string) => void;
    onError: (error: Error) => void;
}

const POKEMON_TYPES = new Set<PokemonType>([
    "normal",
    "fire",
    "water",
    "grass",
    "electric",
    "ice",
    "fighting",
    "poison",
    "ground",
    "flying",
    "psychic",
    "bug",
    "rock",
    "ghost",
    "dragon",
    "dark",
    "steel",
    "fairy",
    "stellar",
]);
const learnsetCache = new Map<string, Promise<Set<string>>>();

export function getBattleMoveForGeneration(
    generation: number,
    move: SimulatorRequestedMove
): BattleMove {
    const data = Dex.forGen(generation).moves.get(move.id);
    if (!data.exists || data.gen > generation) {
        throw new Error(
            `O golpe "${move.move}" não está disponível na geração ${generation}.`
        );
    }

    const moveType = data.type.toLowerCase() as PokemonType;
    if (!POKEMON_TYPES.has(moveType)) {
        throw new Error(`Tipo de golpe não suportado pelo HUD: ${data.type}.`);
    }

    const category = data.category.toLowerCase();
    if (category !== "physical" && category !== "special" && category !== "status") {
        throw new Error(`Categoria de golpe não suportada: ${data.category}.`);
    }

    return {
        id: data.id,
        name: data.name,
        type: moveType,
        category,
        power: data.basePower,
        accuracy: typeof data.accuracy === "number" ? data.accuracy : 100,
        priority: data.priority,
        target: data.target,
        description: data.shortDesc || data.desc || "",
        disabled: move.disabled,
    };
}

export function isSpeciesAvailableForGeneration(
    generation: number,
    speciesName: string
): boolean {
    const species = Dex.forGen(generation).species.get(speciesName);
    return species.exists && species.gen <= generation;
}

export function getPokemonTypesForGeneration(
    generation: number,
    speciesName: string
): string[] {
    const species = Dex.forGen(generation).species.get(speciesName);
    if (!species.exists || species.gen > generation) {
        throw new Error(
            `${speciesName} não está disponível na geração ${generation}.`
        );
    }
    return [...species.types].map((type) => type.toLowerCase());
}

export async function filterLearnableMovesForGeneration(
    generation: number,
    speciesName: string,
    moves: Array<{ id: string; name: string }>
): Promise<Array<{ id: string; name: string }>> {
    const dex = Dex.forGen(generation);
    if (!isSpeciesAvailableForGeneration(generation, speciesName)) return [];

    const cacheKey = `${generation}:${toMoveId(speciesName)}`;
    let learnsetMoves = learnsetCache.get(cacheKey);
    if (!learnsetMoves) {
        learnsetMoves = dex.learnsets.get(speciesName).then((learnset) => {
            const ids = new Set<string>();
            for (const [moveId, sources] of Object.entries(learnset?.learnset ?? {})) {
                if (sources.some((source) => Number(source[0]) <= generation)) {
                    ids.add(moveId);
                }
            }
            return ids;
        });
        learnsetCache.set(cacheKey, learnsetMoves);
    }

    const allowed = await learnsetMoves;
    return moves.filter(({ id, name }) => {
        const moveId = toMoveId(id || name);
        const move = dex.moves.get(moveId);
        return move.exists && move.gen <= generation && allowed.has(moveId);
    });
}

export function toMoveId(moveName: string): string {
    return moveName
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "");
}

const DEFAULT_EVS = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
const DEFAULT_IVS = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };

async function toPokemonSet(
    combatant: BattleCombatant,
    generation: number,
    defaultLevel: number
): Promise<PokemonSet> {
    const dex = Dex.forGen(generation);
    const species = combatant.species ?? combatant.name;
    if (!isSpeciesAvailableForGeneration(generation, species)) {
        throw new Error(
            `${combatant.name} não está disponível na geração ${generation}.`
        );
    }

    const moves = combatant.moves.map((move) => {
        const id = toMoveId(move.name);
        const data = dex.moves.get(id);
        if (!data.exists || data.gen > generation) {
            throw new Error(
                `O golpe "${move.name}" de ${combatant.name} não está disponível na geração ${generation}.`
            );
        }
        return id;
    });
    const learnableMoves = await filterLearnableMovesForGeneration(
        generation,
        species,
        combatant.moves.map((move) => ({
            id: toMoveId(move.name),
            name: move.name,
        }))
    );
    const legalMoveIds = new Set(learnableMoves.map((move) => toMoveId(move.id)));
    const illegalMoves = moves.filter((moveId) => !legalMoveIds.has(moveId));
    if (illegalMoves.length > 0) {
        throw new Error(
            `${combatant.name} tem golpes que não pode aprender na geração ${generation}: ${illegalMoves.join(", ")}.`
        );
    }
    if (moves.length === 0) {
        throw new Error(`${combatant.name} precisa ter ao menos um golpe configurado.`);
    }

    const abilityData = combatant.ability ? dex.abilities.get(combatant.ability) : undefined;
    const itemData = combatant.item ? dex.items.get(combatant.item) : undefined;

    return {
        name: combatant.name,
        species,
        ability:
            generation >= 3 && abilityData?.exists && abilityData.gen <= generation
                ? abilityData.name
                : "",
        item:
            generation >= 2 && itemData?.exists && itemData.gen <= generation
                ? itemData.name
                : "",
        moves,
        level: defaultLevel,
        nature: combatant.nature ?? "Serious",
        gender: "",
        evs: { ...DEFAULT_EVS, ...combatant.evs },
        ivs: { ...DEFAULT_IVS, ...combatant.ivs },
    };
}

function readRequest(chunk: string): SimulatorRequest | undefined {
    const requestLine = chunk
        .split("\n")
        .find((line) => line.startsWith("|request|"));
    if (!requestLine) return undefined;

    const payload = requestLine.slice("|request|".length);
    if (!payload || payload === "null") return undefined;

    const request: unknown = JSON.parse(payload);
    if (!request || typeof request !== "object") return undefined;
    return request as SimulatorRequest;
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
    private callbacks?: PokemonShowdownSimulatorCallbacks;

    async start(
        ruleset: BattleRuleset,
        playerParty: BattleCombatant[],
        enemyParty: BattleCombatant[],
        callbacks: PokemonShowdownSimulatorCallbacks,
        names?: { player?: string; enemy?: string },
        options?: { opponentControl?: "ai" | "remote" }
    ): Promise<void> {
        this.stop();

        const formatId = `gen${ruleset.generation}${
            ruleset.format === "doubles" ? "doubles" : ""
        }customgame`;
        const format = Dex.formats.get(formatId);
        if (!format.exists) {
            throw new Error(
                `O simulador não oferece o formato ${ruleset.format} da geração ${ruleset.generation}.`
            );
        }

        if (playerParty.length === 0 || enemyParty.length === 0) {
            throw new Error("Ambos os lados precisam ter ao menos um Pokémon.");
        }
        if (
            ruleset.format === "doubles" &&
            (playerParty.length < 2 || enemyParty.length < 2)
        ) {
            throw new Error("Batalhas duplas exigem ao menos dois Pokémon por equipe.");
        }

        const level = Math.max(1, Math.min(100, Math.floor(ruleset.level ?? 50)));
        const [playerTeam, enemyTeam] = await Promise.all([
            Promise.all(
                playerParty.map((member) =>
                    toPokemonSet(member, ruleset.generation, level)
                )
            ),
            Promise.all(
                enemyParty.map((member) =>
                    toPokemonSet(member, ruleset.generation, level)
                )
            ),
        ]);

        this.callbacks = callbacks;
        const stream = new BattleStreams.BattleStream({ keepAlive: true });
        const streams = BattleStreams.getPlayerStreams(stream);
        this.battleStream = stream;
        this.playerStreams = streams;

        void this.consume(streams.p1, "player");
        if (options?.opponentControl === "remote") {
            if (!callbacks.onOpponentRequest) {
                this.stop();
                throw new Error("O controle remoto precisa receber os pedidos do oponente.");
            }
            void this.consume(streams.p2, "opponent");
        } else {
            const enemyAI = new RandomPlayerAI(streams.p2);
            void enemyAI.start().catch((error: unknown) => {
                const activeCallbacks = this.callbacks;
                if (!activeCallbacks) return;
                activeCallbacks.onError(
                    error instanceof Error ? error : new Error(String(error))
                );
            });
        }

        const startCommand = [
            `>start ${JSON.stringify({ formatid: formatId })}`,
            `>player p1 ${JSON.stringify({
                name: names?.player ?? "Jogador",
                team: playerTeam,
            })}`,
            `>player p2 ${JSON.stringify({
                name: names?.enemy ?? "Oponente",
                team: enemyTeam,
            })}`,
        ].join("\n");

        try {
            await streams.omniscient.write(startCommand);
        } catch (error) {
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
        this.callbacks = undefined;
        this.playerStreams = undefined;
        const stream = this.battleStream;
        this.battleStream = undefined;
        stream?.destroy();
    }

    private async consume(
        stream: AsyncIterable<string>,
        side: "player" | "opponent"
    ): Promise<void> {
        try {
            for await (const chunk of stream) {
                const callbacks = this.callbacks;
                if (!callbacks) return;

                if (side === "player") callbacks.onProtocol(chunk);
                const request = readRequest(chunk);
                if (request) {
                    if (side === "player") {
                        callbacks.onRequest(request);
                    } else {
                        callbacks.onOpponentRequest?.(request);
                    }
                } else {
                    const protocolError = readProtocolError(chunk);
                    if (protocolError) callbacks.onError(protocolError);
                }
            }
        } catch (error) {
            this.callbacks?.onError(
                error instanceof Error ? error : new Error(String(error))
            );
        }
    }
}