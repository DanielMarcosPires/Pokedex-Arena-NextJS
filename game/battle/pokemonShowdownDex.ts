import { Dex } from "@pkmn/sim";
import type { BattleMove, PokemonType } from "./effectiveness/getTypeEffectiveness";

export interface SimulatorRequestedMove {
    move: string;
    id: string;
    pp: number;
    maxpp: number;
    target: string;
    disabled?: boolean;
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

export function toMoveId(moveName: string): string {
    return moveName
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "");
}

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