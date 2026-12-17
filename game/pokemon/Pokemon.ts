import type { PokemonSprites } from "@/components/game/team-builder/PartySlotsPreview";
import { classifyMoveLearningSources, type MoveLearningSource } from "./moveLearningMethods.ts";

export interface PokemonStats {
  hp: number;
  attack: number;
  defense: number;
  specialAttack: number;
  specialDefense: number;
  speed: number;
}

export interface PokemonAbilitySummary {
  name: string;
  isHidden: boolean;
}

export interface PokeApiStatItem {
  base_stat: number;
  effort: number;
  stat: {
    name: string;
    url: string;
  };
}

export interface PokeApiMoveVersionDetail {
  level_learned_at: number;
  move_learn_method: {
    name: string;
    url: string;
  };
  version_group: {
    name: string;
    url: string;
  };
}

export interface PokeApiMoveItem {
  move: {
    name: string;
    url: string;
  };
  version_group_details: PokeApiMoveVersionDetail[];
}

export interface PokemonMoveSummary {
  name: string;
  levelLearnedAt: number;
  learnMethod: string;
  learningSources?: MoveLearningSource[];
}

export type Sprites = {
  back_default: string;
  back_shiny: string;
  front_default: string;
  front_shiny: string;
  other: {
    dream_world: {
      dream_default: string;
    };
    home: {
      front_default: string;
      front_shiny: string;
    };
    "official-artwork": {
      front_default: string;
      front_shiny: string;
    };
  };
};

export interface PokeApiPokemonResponse {
  id: number;
  name: string;
  types: Array<{
    slot: number;
    type: {
      name: string;
      url: string;
    };
  }>;
  abilities: Array<{
    ability: { name: string; url: string };
    is_hidden: boolean;
    slot: number;
  }>;
  moves: PokeApiMoveItem[];
  stats: PokeApiStatItem[] | PokemonStats;
  sprites: Sprites;
}

const EMPTY_MOVE_DETAIL: PokeApiMoveVersionDetail = {
  level_learned_at: 0,
  move_learn_method: {
    name: "level-up",
    url: "",
  },
  version_group: {
    name: "",
    url: "",
  },
};

function readStatValue(byName: Map<string, number>, key: string): number {
  const found = byName.get(key);
  return typeof found === "number" && Number.isFinite(found) ? found : 0;
}

function normalizePokemonSprites(rawSprites: Sprites): PokemonSprites {
  const frontDefault =
    typeof rawSprites.front_default === "string"
      ? rawSprites.front_default.trim()
      : "";

  return {
    front_default: frontDefault,
  };
}

function normalizeStats(stats: PokeApiStatItem[] | PokemonStats): PokemonStats {
  if (!Array.isArray(stats)) {
    return {
      hp: stats.hp,
      attack: stats.attack,
      defense: stats.defense,
      specialAttack: stats.specialAttack,
      specialDefense: stats.specialDefense,
      speed: stats.speed,
    };
  }

  const byName = new Map<string, number>();
  for (let i = 0; i < stats.length; i += 1) {
    const item = stats[i];
    byName.set(item.stat.name, item.base_stat);
  }

  return {
    hp: readStatValue(byName, "hp"),
    attack: readStatValue(byName, "attack"),
    defense: readStatValue(byName, "defense"),
    specialAttack: readStatValue(byName, "special-attack"),
    specialDefense: readStatValue(byName, "special-defense"),
    speed: readStatValue(byName, "speed"),
  };
}

function normalizeMoves(moves: PokeApiMoveItem[]): PokemonMoveSummary[] {
  const normalized: PokemonMoveSummary[] = [];

  for (let i = 0; i < moves.length; i += 1) {
    const item = moves[i];
    const details = item.version_group_details;
    const latestDetail =
      details.length > 0 ? details[details.length - 1] : EMPTY_MOVE_DETAIL;

    const levelLearnedAt = Number.isFinite(latestDetail.level_learned_at)
      ? latestDetail.level_learned_at
      : 0;

    const rawLearnMethod = latestDetail.move_learn_method.name.trim();
    const learnMethod = rawLearnMethod.length > 0 ? rawLearnMethod : "level-up";

    normalized.push({
      name: item.move.name,
      levelLearnedAt,
      learnMethod,
      learningSources: classifyMoveLearningSources(item.move.name, details),
    });
  }

  return normalized;
}

export class Pokemon {
  public readonly id: string;
  public readonly serialId: string;
  public readonly name: string;
  public readonly types: string[];
  public readonly abilities: PokemonAbilitySummary[];
  public readonly moves: PokemonMoveSummary[];
  public readonly stats: PokemonStats;
  private readonly sprite: Sprites;
  sprites: PokemonSprites;

  constructor(pokemon: PokeApiPokemonResponse) {
    const resolvedId = String(pokemon.id);
    const resolvedSprites = normalizePokemonSprites(pokemon.sprites);
    this.sprites = resolvedSprites;
    this.id = resolvedId;
    this.serialId = resolvedId;
    this.name = pokemon.name;

    const resolvedTypes: string[] = [];
    for (let i = 0; i < pokemon.types.length; i += 1) {
      resolvedTypes.push(pokemon.types[i].type.name);
    }
    this.types = resolvedTypes;

    const resolvedAbilities: PokemonAbilitySummary[] = [];
    for (let i = 0; i < pokemon.abilities.length; i += 1) {
      const abilityEntry = pokemon.abilities[i];
      resolvedAbilities.push({
        name: abilityEntry.ability.name,
        isHidden: abilityEntry.is_hidden,
      });
    }
    this.abilities = resolvedAbilities;

    this.moves = normalizeMoves(pokemon.moves);
    this.stats = normalizeStats(pokemon.stats);
    this.sprite = pokemon.sprites;
  }

  public getTypes(): string[] {
    return this.types;
  }

  public getSprites(): Sprites {
    return this.sprite;
  }
}
