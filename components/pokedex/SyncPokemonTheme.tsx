"use client";

import { useEffect } from "react";
import {
    PokemonInfoData,
    usePokemonTheme,
} from "@/context/pokemonThemeContext";

export interface SyncPokemonThemeProps {
    types: string[];
    pokemon: PokemonInfoData;
    hasPokemon?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cloneStringArray(list: unknown): string[] {
    const result: string[] = [];
    if (!Array.isArray(list)) {
        return result;
    }
    for (let i = 0; i < list.length; i += 1) {
        const item = list[i];
        if (typeof item === "string" && item.trim().length > 0) {
            result.push(item.trim());
        }
    }
    return result;
}

function hasConcretePokemonName(pokemon: PokemonInfoData): boolean {
    if (!isRecord(pokemon)) {
        return false;
    }
    return typeof pokemon.name === "string" && pokemon.name.trim().length > 0;
}

export default function SyncPokemonTheme({
    types,
    pokemon,
    hasPokemon = true,
}: SyncPokemonThemeProps) {
    const { setTypes, setPokemon } = usePokemonTheme();

    useEffect(() => {
        const nextTypes = cloneStringArray(types);
        setTypes(nextTypes);

        if (hasPokemon && hasConcretePokemonName(pokemon)) {
            setPokemon(pokemon);
        }
    }, [types, pokemon, hasPokemon, setTypes, setPokemon]);

    return null;
}