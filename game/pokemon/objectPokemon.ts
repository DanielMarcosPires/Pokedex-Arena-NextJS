import { getPokemonInfo, getPokemonList } from "@/data/pokeapi/data";
import { Pokemon } from "./Pokemon";

export function createPokemonLoader(
    listNames: () => Promise<string[]>,
    fetchMember: (name: string) => Promise<Pokemon>,
) {
    async function loadFeaturedPokemon(pick: (count: number) => number) {
        const names = await listNames();
        if (!names.length) return null;
        const selected = names[pick(names.length)];
        return fetchMember(selected);
    }

    // The team builder shares the in-flight work across mounts. Keep successful
    // entries so retrying a partial load only fetches the missing members.
    const members = new Map<string, Promise<Pokemon>>();
    let pool: Promise<{ pokemon: Pokemon[]; unavailable: number }> | undefined;

    function loadMember(name: string) {
        const cached = members.get(name);
        if (cached) return cached;
        const pending = fetchMember(name)
            .catch(error => {
                members.delete(name);
                throw error;
            });
        members.set(name, pending);
        return pending;
    }

    async function fetchPool() {
        const results = await listNames();
        const loaded: (Pokemon | undefined)[] = new Array(results.length);
        let cursor = 0;
        async function worker() {
            while (cursor < results.length) {
                const index = cursor++;
                loaded[index] = await loadMember(results[index]).catch(() => undefined);
            }
        }
        await Promise.all(Array.from({ length: Math.min(8, results.length) }, worker));
        const pokemon = loaded.filter((member): member is Pokemon => member !== undefined);
        return { pokemon, unavailable: results.length - pokemon.length };
    }

    function loadPokemonPool() {
        pool ??= fetchPool().finally(() => { pool = undefined; });
        return pool;
    }

    return { loadFeaturedPokemon, loadPokemonPool };
}

export const { loadFeaturedPokemon, loadPokemonPool } = createPokemonLoader(
    async () => (await getPokemonList()).data.results.map(entry => entry.name),
    async name => new Pokemon(await getPokemonInfo(name)),
);
