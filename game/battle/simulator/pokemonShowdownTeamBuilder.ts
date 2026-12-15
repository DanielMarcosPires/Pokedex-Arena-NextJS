import { simulatorNickname } from "../turn/partyIdentity";
import { Dex, type PokemonSet } from "@pkmn/sim";
import type { BattleCombatant } from "../BattleStats";
import type { BattleRuleset } from "./pokemonShowdownSimulator";
import {
    isSpeciesAvailableForGeneration,
    toMoveId,
} from "./pokemonShowdownDex";

const DEFAULT_EVS = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
const DEFAULT_IVS = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
const MAX_MOVES_PER_SET = 4;

function toDexId(value?: string): string {
    return (value || "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "");
}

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
    const safeLevel =
        typeof level === "number" && Number.isFinite(level) ? Math.floor(level) : 50;
    return Math.max(1, Math.min(100, safeLevel));
}

export async function toPokemonSet(
    combatant: BattleCombatant,
    generation: number,
    defaultLevel: number,
    partyIndex: number
): Promise<PokemonSet> {
    const dex = Dex.forGen(generation);
    const species = combatant.species ?? combatant.name;
    if (!isSpeciesAvailableForGeneration(generation, species)) {
        throw new Error(
            `${combatant.name} não está disponível na geração ${generation}.`
        );
    }

    if (combatant.moves.length === 0) {
        throw new Error(`${combatant.name} precisa ter ao menos um golpe configurado.`);
    }

    if (combatant.moves.length > MAX_MOVES_PER_SET) {
        throw new Error(
            `${combatant.name} não pode ter mais de ${MAX_MOVES_PER_SET} golpes configurados.`
        );
    }

    const moves = combatant.moves.map((move) => toMoveId(move.id || move.name));

    const abilityId = toDexId(combatant.ability);
    const itemId = toDexId(combatant.item);
    const abilityData = abilityId ? dex.abilities.get(abilityId) : undefined;
    const itemData = itemId ? dex.items.get(itemId) : undefined;
    return {
        name: simulatorNickname(combatant.name, partyIndex),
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
        level: normalizeBattleLevel(defaultLevel),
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
    names: { player?: string; enemy?: string }
): string {
    const playerName = names?.player?.trim() || "Jogador";
    const enemyName = names?.enemy?.trim() || "Oponente";

    return [
        `>start ${JSON.stringify({ formatid: formatId })}`,
        `>player p1 ${JSON.stringify({
            name: playerName,
            team: playerTeam,
        })}`,
        `>player p2 ${JSON.stringify({
            name: enemyName,
            team: enemyTeam,
        })}`,
    ].join("\n");
}