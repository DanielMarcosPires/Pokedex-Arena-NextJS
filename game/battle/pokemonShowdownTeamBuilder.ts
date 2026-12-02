import { Dex, type PokemonSet } from "@pkmn/sim";
import type { BattleCombatant } from "./BattleStats";
import type { BattleRuleset } from "./pokemonShowdownSimulator";
import {
    filterLearnableMovesForGeneration,
    isSpeciesAvailableForGeneration,
    toMoveId,
} from "./pokemonShowdownDex";

const DEFAULT_EVS = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
const DEFAULT_IVS = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };

export function resolveBattleFormatId(ruleset: BattleRuleset): string {
    const formatId = `gen${ruleset.generation}${
        ruleset.format === "doubles" ? "doubles" : ""
    }customgame`;
    const format = Dex.formats.get(formatId);
    if (!format.exists) {
        throw new Error(
            `O simulador não oferece o formato ${ruleset.format} da geração ${ruleset.generation}.`
        );
    }
    return formatId;
}

export function validatePartyCounts(
    ruleset: BattleRuleset,
    playerParty: BattleCombatant[],
    enemyParty: BattleCombatant[]
): void {
    if (playerParty.length === 0 || enemyParty.length === 0) {
        throw new Error("Ambos os lados precisam ter ao menos um Pokémon.");
    }
    if (
        ruleset.format === "doubles" &&
        (playerParty.length < 2 || enemyParty.length < 2)
    ) {
        throw new Error("Batalhas duplas exigem ao menos dois Pokémon por equipe.");
    }
}

export function normalizeBattleLevel(level?: number): number {
    return Math.max(1, Math.min(100, Math.floor(level ?? 50)));
}

export async function toPokemonSet(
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

export function buildStartCommand(
    formatId: string,
    playerTeam: PokemonSet[],
    enemyTeam: PokemonSet[],
    names?: { player?: string; enemy?: string }
): string {
    return [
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
}