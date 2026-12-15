import type { PokeApiPokemonResponse } from "@/game/pokemon/Pokemon";
import axios from "axios";

const pokeAPI = "https://pokeapi.co/api/v2";

export const api = axios.create({
    baseURL: pokeAPI,
    headers: {
        "Content-Type": "application/json",
    },
});

export async function getPokemonList(limit = 151, offset = 0) {
    return api.get<{ results: { name: string; url: string }[] }>("/pokemon", {
        timeout: 12000,
        params: { limit, offset },
    });
}

export async function getPokemonInfo(name = "Mightyena") {
    const { data } = await api.get<PokeApiPokemonResponse>(`/pokemon/${name}`, { timeout: 12000 });
    return data;
}

export async function searchPokemonInfo(name = "1") {
    const { data } = await api.get(`/pokemon/${name}`);
    return data;
}

export async function getMoveInfo(nameOrUrl: string | number) {
    const target = String(nameOrUrl).toLowerCase();
    const { data } = target.startsWith("http")
        ? await axios.get(target)
        : await api.get(`/move/${target}`);
    return data;
}

export async function getAbilityInfo(nameOrUrl: string | number) {
    const target = String(nameOrUrl).toLowerCase();
    const { data } = target.startsWith("http")
        ? await axios.get(target)
        : await api.get(`/ability/${target}`);
    return data;
}