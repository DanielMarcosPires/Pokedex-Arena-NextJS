import { Dex } from "@pkmn/sim";
import type { BattleMove, PokemonType } from "../effectiveness/getTypeEffectiveness";

export interface SimulatorRequestedMove {
    move: string;
    id: string;
    pp: number;
    maxpp: number;
    target: string;
    disabled: boolean;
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

const MAX_LEARNSET_CACHE_SIZE = 500;
const learnsetCache = new Map<string, Promise<Set<string>>>();

function touchLearnsetCache(
    key: string,
    promise: Promise<Set<string>>
): Promise<Set<string>> {
    learnsetCache.delete(key);
    learnsetCache.set(key, promise);
    return promise;
}

function cacheLearnset(
    key: string,
    promise: Promise<Set<string>>
): Promise<Set<string>> {
    if (learnsetCache.size >= MAX_LEARNSET_CACHE_SIZE) {
        const oldestKey = learnsetCache.keys().next().value;
        if (oldestKey !== undefined) {
            learnsetCache.delete(oldestKey);
        }
    }

    const guarded = promise.catch((err) => {
        learnsetCache.delete(key);
        throw err;
    });

    learnsetCache.set(key, guarded);
    return guarded;
}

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
    const normalizedId = toMoveId(move.id || move.move);
    const baseId = normalizedId.replace(/\d+$/, "");
    const genDex = Dex.forGen(generation);

    let data = genDex.moves.get(normalizedId);
    if (!data.exists && baseId) {
        data = genDex.moves.get(baseId);
    }
    if (!data.exists) {
        data = Dex.moves.get(normalizedId);
    }
    if (!data.exists && baseId) {
        data = Dex.moves.get(baseId);
    }

    if (!data.exists) {
        throw new Error(`O golpe "${move.move}" não foi encontrado.`);
    }

    const moveType = data.type.toLowerCase() as PokemonType;
    const category = data.category.toLowerCase();
    const validCategory =
        category === "physical" || category === "special" || category === "status"
            ? category
            : "physical";

    const rawBoosts = data.boosts;
    const selfBoosts = rawBoosts
        ? Object.entries(rawBoosts)
            .filter(([, stages]) => typeof stages === "number" && stages > 0)
            .map(([stat, stages]) => ({
                stat: stat as BattleMove["selfBoost"]["stat"],
                stages: stages as number,
                chance: 100,
            }))
        : [];

    const firstSelfBoost = selfBoosts[0] ?? {
        stat: "attack" as BattleMove["selfBoost"]["stat"],
        stages: 0,
    };

    const targetDebuffs = rawBoosts
        ? Object.entries(rawBoosts)
            .filter(([, stages]) => typeof stages === "number" && stages < 0)
            .map(([stat, stages]) => ({
                stat: stat as BattleMove["targetDebuff"]["stat"],
                stages: Math.abs(stages as number),
                chance: 100,
            }))
        : [];

    const firstTargetDebuff = targetDebuffs[0] ?? {
        stat: "attack" as BattleMove["targetDebuff"]["stat"],
        stages: 0,
        chance: 0,
    };

    const rawStatus = data.status ? data.status.toLowerCase() : "";
    const statusCondition = (
        rawStatus === "psn"
            ? "poison"
            : rawStatus === "tox"
                ? "bad-poison"
                : rawStatus === "slp"
                    ? "sleep"
                    : rawStatus === "brn"
                        ? "burn"
                        : rawStatus === "par"
                            ? "paralysis"
                            : rawStatus === "frz"
                                ? "freeze"
                                : "poison"
    ) as BattleMove["statusEffect"]["status"];

    const statusChance =
        rawStatus.length > 0
            ? typeof data.secondary?.chance === "number"
                ? data.secondary.chance
                : 100
            : 0;

    const minHits =
        Array.isArray(data.multihit) && typeof data.multihit[0] === "number"
            ? data.multihit[0]
            : typeof data.multihit === "number"
                ? data.multihit
                : 1;

    const maxHits =
        Array.isArray(data.multihit) && typeof data.multihit[1] === "number"
            ? data.multihit[1]
            : typeof data.multihit === "number"
                ? data.multihit
                : 1;

    const drainRatio =
        typeof data.drain === "number"
            ? data.drain
            : Array.isArray(data.drain) && typeof data.drain[0] === "number" && typeof data.drain[1] === "number" && data.drain[1] > 0
                ? data.drain[0] / data.drain[1]
                : 0;

    const recoilRatio =
        typeof data.recoil === "number"
            ? data.recoil
            : Array.isArray(data.recoil) && typeof data.recoil[0] === "number" && typeof data.recoil[1] === "number" && data.recoil[1] > 0
                ? data.recoil[0] / data.recoil[1]
                : 0;

    const healRatio =
        typeof data.heal === "number"
            ? data.heal
            : Array.isArray(data.heal) && typeof data.heal[0] === "number" && typeof data.heal[1] === "number" && data.heal[1] > 0
                ? data.heal[0] / data.heal[1]
                : 0;

    return {
        id: data.id,
        name: data.name,
        type: POKEMON_TYPES.has(moveType) ? moveType : "normal",
        category: validCategory,
        power: data.basePower,
        accuracy: typeof data.accuracy === "number" ? data.accuracy : 100,
        priority: data.priority,
        target: move.target || data.target,
        pp: move.pp > 0 ? move.pp : data.pp,
        maxPp: move.maxpp > 0 ? move.maxpp : data.pp,
        selfBoost: firstSelfBoost,
        selfBoosts,
        targetDebuff: firstTargetDebuff,
        targetDebuffs,
        statusEffect: {
            status: statusCondition,
            chance: statusChance,
            target: "enemy",
        },
        healRatio,
        drainRatio,
        recoilRatio,
        minHits,
        maxHits,
        criticalStage: typeof data.critRatio === "number" ? Math.max(0, data.critRatio - 1) : 0,
        disabled: move.disabled,
        description: data.shortDesc || data.desc || "",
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
): PokemonType[] {
    const species = Dex.forGen(generation).species.get(speciesName);
    if (!species.exists || species.gen > generation) {
        throw new Error(
            `${speciesName} não está disponível na geração ${generation}.`
        );
    }

    return species.types
        .map((type) => type.toLowerCase() as PokemonType)
        .filter((type): type is PokemonType => POKEMON_TYPES.has(type));
}

export async function filterLearnableMovesForGeneration(
    generation: number,
    speciesName: string,
    moves: Array<{ id: string; name: string }>
): Promise<Array<{ id: string; name: string }>> {
    const dex = Dex.forGen(generation);
    if (!isSpeciesAvailableForGeneration(generation, speciesName)) return [];

    const speciesId = toMoveId(speciesName);
    if (!speciesId) return [];

    const cacheKey = `${generation}:${speciesId}`;
    const cached = learnsetCache.get(cacheKey);
    let learnsetMoves: Promise<Set<string>>;

    if (cached) {
        learnsetMoves = touchLearnsetCache(cacheKey, cached);
    } else {
        const fetched = dex.learnsets.get(speciesId).then((learnset) => {
            const ids = new Set<string>();
            for (const [moveId, sources] of Object.entries(learnset?.learnset ?? {})) {
                const availableInGen = sources.some((source) => {
                    const sourceGen = Number(source[0]);
                    return !Number.isNaN(sourceGen) && sourceGen <= generation;
                });
                if (availableInGen) {
                    ids.add(moveId);
                }
            }
            return ids;
        });

        learnsetMoves = cacheLearnset(cacheKey, fetched);
    }

    const allowed = await learnsetMoves;

    const filteredMoves = moves.filter(({ id, name }) => {
        const moveId = toMoveId(id || name);
        if (!moveId) return false;

        const move = dex.moves.get(moveId);

        return move.exists &&
            move.gen <= generation &&
            allowed.has(moveId);
    });

    console.group(`[Move Filter] ${speciesName}`);

    console.log("Geração:", generation);
    console.log("Quantidade original:", moves.length);
    console.log("Quantidade final:", filteredMoves.length);

    console.table(
        moves.map(({ id, name }) => {
            const moveId = toMoveId(id || name);
            const move = dex.moves.get(moveId);

            return {
                golpe: name,
                existe: move.exists,
                geração: move.gen,
                aprendível: allowed.has(moveId),
                nãoPadrão: move.isNonstandard,
                aprovado: filteredMoves.some(m => m.id === id)
            };
        })
    );

    console.groupEnd();

    return filteredMoves;
}