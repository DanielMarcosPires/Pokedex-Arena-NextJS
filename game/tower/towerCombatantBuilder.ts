import type { BattleCombatant } from "../battle/BattleStats";
import type { BattleMove, StatBoostTarget } from "../battle/BattleRules";

const FALLBACK_MOVES: Record<string, BattleMove[]> = {
    grass: [
        { id: "vine-whip", name: "Vine Whip", type: "grass", category: "physical", power: 45, accuracy: 100, description: "Chicoteia o alvo com cipós." },
        { id: "tackle", name: "Tackle", type: "normal", category: "physical", power: 40, accuracy: 100, description: "Investida física direta." },
    ],
    fire: [
        { id: "ember", name: "Ember", type: "fire", category: "special", power: 40, accuracy: 100, description: "Lança pequenas brasas no alvo." },
        { id: "scratch", name: "Scratch", type: "normal", category: "physical", power: 40, accuracy: 100, description: "Arranha o alvo com garras." },
    ],
    water: [
        { id: "water-gun", name: "Water Gun", type: "water", category: "special", power: 40, accuracy: 100, description: "Dispara um jato de água." },
        { id: "tackle", name: "Tackle", type: "normal", category: "physical", power: 40, accuracy: 100, description: "Investida física direta." },
    ],
    normal: [
        { id: "tackle", name: "Tackle", type: "normal", category: "physical", power: 40, accuracy: 100, description: "Investida física direta." },
        { id: "quick-attack", name: "Quick Attack", type: "normal", category: "physical", power: 40, accuracy: 100, description: "Golpe rápido." },
    ],
};

interface PokeApiStat {
    base_stat: number;
    stat: { name: string };
}

interface PokeApiType {
    type: { name: string };
}

function createInitialStages(): Partial<Record<StatBoostTarget, number>> {
    return {
        attack: 0,
        defense: 0,
        speed: 0,
    };
}

export async function buildCombatantFromPokeApi(
    speciesId: number,
    fallbackName: string,
    level: number,
    overrideTypes?: string[]
): Promise<BattleCombatant> {
    const uniqueId = `sp${speciesId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    try {
        const res = await fetch(`https://pokeapi.co/api/v2/pokemon/${speciesId}`);
        if (!res.ok) throw new Error("PokéAPI request failed");

        const data = await res.json();
        const name: string =
            typeof data.name === "string" && data.name.length > 0
                ? data.name.charAt(0).toUpperCase() + data.name.slice(1)
                : fallbackName;

        const types: string[] = overrideTypes?.length
            ? overrideTypes
            : Array.isArray(data.types)
              ? data.types.map((t: PokeApiType) => t.type.name)
              : ["normal"];

        const statMap = new Map<string, number>();
        if (Array.isArray(data.stats)) {
            for (const s of data.stats as PokeApiStat[]) {
                statMap.set(s.stat.name, s.base_stat);
            }
        }

        const baseHp = statMap.get("hp") ?? 50;
        const baseAtk = statMap.get("attack") ?? 55;
        const baseDef = statMap.get("defense") ?? 50;
        const baseSpAtk = statMap.get("special-attack") ?? 55;
        const baseSpDef = statMap.get("special-defense") ?? 50;
        const baseSpeed = statMap.get("speed") ?? 50;

        const maxHp = Math.max(20, Math.floor((2 * baseHp * level) / 100 + level + 10));
        const attack = Math.max(10, Math.floor((2 * baseAtk * level) / 100 + 5));
        const defense = Math.max(10, Math.floor((2 * baseDef * level) / 100 + 5));
        const specialAttack = Math.max(10, Math.floor((2 * baseSpAtk * level) / 100 + 5));
        const specialDefense = Math.max(10, Math.floor((2 * baseSpDef * level) / 100 + 5));
        const speed = Math.max(10, Math.floor((2 * baseSpeed * level) / 100 + 5));

        const spriteUrl: string =
            data.sprites?.other?.["official-artwork"]?.front_default ??
            data.sprites?.front_default ??
            "";

        const primaryType = types[0] ?? "normal";
        const moves = FALLBACK_MOVES[primaryType] ?? FALLBACK_MOVES.normal;

        return {
            id: uniqueId,
            name,
            types,
            currentHp: maxHp,
            maxHp,
            attack,
            defense,
            specialAttack,
            specialDefense,
            speed,
            spriteUrl,
            moves,
            statStages: createInitialStages(),
        };
    } catch {
        const primaryType = overrideTypes?.[0] ?? "normal";
        const maxHp = 35 + level * 3;
        return {
            id: uniqueId,
            name: fallbackName,
            types: [primaryType],
            currentHp: maxHp,
            maxHp,
            attack: 14 + level * 2,
            defense: 12 + level * 2,
            specialAttack: 14 + level * 2,
            specialDefense: 12 + level * 2,
            speed: 13 + level * 2,
            spriteUrl: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${speciesId}.png`,
            moves: FALLBACK_MOVES[primaryType] ?? FALLBACK_MOVES.normal,
            statStages: createInitialStages(),
        };
    }
}