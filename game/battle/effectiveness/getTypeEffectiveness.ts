export type PokemonType =
  | "normal"
  | "fire"
  | "water"
  | "grass"
  | "electric"
  | "ice"
  | "fighting"
  | "poison"
  | "ground"
  | "flying"
  | "psychic"
  | "bug"
  | "rock"
  | "ghost"
  | "dragon"
  | "dark"
  | "steel"
  | "fairy"
  | "stellar";

export type MoveCategory = "physical" | "special" | "status";

export type StatBoostTarget =
  | "attack"
  | "defense"
  | "specialAttack"
  | "specialDefense"
  | "speed";

export type BattleStatusEffect =
  | "poison"
  | "bad-poison"
  | "burn"
  | "paralysis"
  | "sleep"
  | "freeze";

export interface BattleMoveStatChange {
  stat: StatBoostTarget;
  stages: number;
  chance: number;
}

export interface BattleMove {
  id: string;
  name: string;
  type: PokemonType;
  category: MoveCategory;
  power: number;
  accuracy: number;
  description: string;
  priority: number;
  target: string;
  pp:number;
  maxPp:number;
  selfBoost: {
    stat: StatBoostTarget;
    stages: number;
  };
  selfBoosts: BattleMoveStatChange[];
  targetDebuff: {
    stat: StatBoostTarget;
    stages: number;
    chance: number;
  };
  targetDebuffs: BattleMoveStatChange[];
  statusEffect: {
    status: BattleStatusEffect;
    chance: number;
    target: "self" | "enemy";
  };
  healRatio: number;
  drainRatio: number;
  recoilRatio: number;
  minHits: number;
  maxHits: number;
  criticalStage: number;
  disabled: boolean;
}

/**
 * Tabela: TYPE_CHART[tipoDoGolpe][tipoDoDefensor] = multiplicador
 * Quando não listado, o multiplicador padrão é 1.
 */
export const TYPE_CHART: Partial<Record<PokemonType, Partial<Record<PokemonType, number>>>> = {
  normal: {
    rock: 0.5,
    ghost: 0,
    steel: 0.5,
  },
  fire: {
    fire: 0.5,
    water: 0.5,
    grass: 2,
    ice: 2,
    bug: 2,
    rock: 0.5,
    dragon: 0.5,
    steel: 2,
  },
  water: {
    fire: 2,
    water: 0.5,
    grass: 0.5,
    ground: 2,
    rock: 2,
    dragon: 0.5,
  },
  grass: {
    fire: 0.5,
    water: 2,
    grass: 0.5,
    poison: 0.5,
    ground: 2,
    flying: 0.5,
    bug: 0.5,
    rock: 2,
    dragon: 0.5,
    steel: 0.5,
  },
  electric: {
    water: 2,
    grass: 0.5,
    electric: 0.5,
    ground: 0,
    flying: 2,
    dragon: 0.5,
  },
  ice: {
    fire: 0.5,
    water: 0.5,
    grass: 2,
    ice: 0.5,
    ground: 2,
    flying: 2,
    dragon: 2,
    steel: 0.5,
  },
  fighting: {
    normal: 2,
    ice: 2,
    poison: 0.5,
    flying: 0.5,
    psychic: 0.5,
    bug: 0.5,
    rock: 2,
    ghost: 0,
    dark: 2,
    steel: 2,
    fairy: 0.5,
  },
  poison: {
    grass: 2,
    poison: 0.5,
    ground: 0.5,
    rock: 0.5,
    ghost: 0.5,
    steel: 0,
    fairy: 2,
  },
  ground: {
    fire: 2,
    grass: 0.5,
    electric: 2,
    poison: 2,
    flying: 0,
    bug: 0.5,
    rock: 2,
    steel: 2,
  },
  flying: {
    grass: 2,
    electric: 0.5,
    fighting: 2,
    bug: 2,
    rock: 0.5,
    steel: 0.5,
  },
  psychic: {
    fighting: 2,
    poison: 2,
    psychic: 0.5,
    dark: 0,
    steel: 0.5,
  },
  bug: {
    fire: 0.5,
    grass: 2,
    fighting: 0.5,
    poison: 0.5,
    flying: 0.5,
    psychic: 2,
    ghost: 0.5,
    dark: 2,
    steel: 0.5,
    fairy: 0.5,
  },
  rock: {
    fire: 2,
    ice: 2,
    fighting: 0.5,
    ground: 0.5,
    flying: 2,
    bug: 2,
    steel: 0.5,
  },
  ghost: {
    normal: 0,
    psychic: 2,
    ghost: 2,
    dark: 0.5,
  },
  dragon: {
    dragon: 2,
    steel: 0.5,
    fairy: 0,
  },
  dark: {
    fighting: 0.5,
    psychic: 2,
    ghost: 2,
    dark: 0.5,
    fairy: 0.5,
  },
  steel: {
    fire: 0.5,
    water: 0.5,
    electric: 0.5,
    ice: 2,
    rock: 2,
    steel: 0.5,
    fairy: 2,
  },
  fairy: {
    fire: 0.5,
    fighting: 2,
    poison: 0.5,
    dragon: 2,
    dark: 2,
    steel: 0.5,
  },
};

export function getTypeEffectiveness(
  moveType: PokemonType,
  defenderTypes: string[]
): number {
  if (!defenderTypes || defenderTypes.length === 0) return 1;

  const chartForMove = TYPE_CHART[moveType] ?? {};
  return defenderTypes.reduce((multiplier, rawType) => {
    const defType = rawType.toLowerCase() as PokemonType;
    const factor = chartForMove[defType] ?? 1;
    return multiplier * factor;
  }, 1);
}