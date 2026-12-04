"use client";

import React, { createContext, useContext, useState } from "react";
import { PokemonAbilitySummary, PokemonMoveSummary } from "@/game/pokemon/Pokemon";

export interface PokemonInfoData {
  name: string;
  types: string[];
  abilities: PokemonAbilitySummary[];
  moves: PokemonMoveSummary[];
  description: string;
  sprite: string;
  stats: {
    hp: number;
    attack: number;
    defense: number;
    specialAttack: number;
    specialDefense: number;
    speed: number;
  };
}

export const EMPTY_POKEMON_INFO: PokemonInfoData = {
  name: "",
  types: [],
  abilities: [],
  moves: [],
  description: "",
  sprite: "",
  stats: {
    hp: 0,
    attack: 0,
    defense: 0,
    specialAttack: 0,
    specialDefense: 0,
    speed: 0,
  },
};

interface PokemonThemeContextType {
  types: string[];
  setTypes: (types: string[]) => void;
  pokemon: PokemonInfoData;
  setPokemon: (pokemon: PokemonInfoData) => void;
}

const DEFAULT_POKEMON_THEME_CONTEXT: PokemonThemeContextType = {
  types: [],
  setTypes: () => {},
  pokemon: EMPTY_POKEMON_INFO,
  setPokemon: () => {},
};

const PokemonThemeContext = createContext<PokemonThemeContextType>(
  DEFAULT_POKEMON_THEME_CONTEXT
);

interface PokemonThemeProviderProps {
  children: React.ReactNode;
  initialTypes: string[];
  initialPokemon: PokemonInfoData;
}

export function PokemonThemeProvider({
  children,
  initialTypes,
  initialPokemon,
}: PokemonThemeProviderProps) {
  const [types, setTypes] = useState<string[]>(initialTypes);
  const [pokemon, setPokemon] = useState<PokemonInfoData>(initialPokemon);

  return (
    <PokemonThemeContext.Provider
      value={{ types, setTypes, pokemon, setPokemon }}
    >
      {children}
    </PokemonThemeContext.Provider>
  );
}

export function usePokemonTheme(): PokemonThemeContextType {
  return useContext(PokemonThemeContext);
}