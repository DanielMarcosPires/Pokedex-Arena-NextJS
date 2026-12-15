import { test } from "node:test";
import assert from "node:assert/strict";
import { jiti } from "./project.ts";

import type { Pokemon } from "../game/pokemon/Pokemon";

const { createPokemonLoader } = jiti("../game/pokemon/objectPokemon") as typeof import("../game/pokemon/objectPokemon");

test("the featured member loads one record, and the pool retries only failed entries", async () => {
    const names = Array.from({ length: 12 }, (_, i) => "member" + i);
    const calls: string[] = [];
    let active = 0, peak = 0, fail = true;
    const { loadFeaturedPokemon, loadPokemonPool } = createPokemonLoader(
        async () => {
            calls.push("list");
            return names;
        },
        async name => {
            calls.push(name);
            if (fail && name === names[3]) throw new Error("Temporary failure");
            peak = Math.max(peak, ++active);
            await new Promise(resolve => setTimeout(resolve, 1));
            active--;
            return { name } as Pokemon;
        },
    );
    const featured = await loadFeaturedPokemon(() => 7);
    assert.equal(featured?.name, names[7]);
    assert.deepEqual(calls, ["list", "member7"]);
    calls.length = 0;
    const pending = loadPokemonPool();
    assert.equal(loadPokemonPool(), pending);
    const partial = await pending;
    assert.equal(partial.unavailable, 1);
    assert.equal(partial.pokemon.length, 11);
    assert.equal(peak, 8);
    fail = false;
    calls.length = 0;
    const complete = await loadPokemonPool();
    assert.deepEqual(complete.pokemon.map(member => member.name), names);
    assert.deepEqual(calls, ["list", "member3"]);
});
