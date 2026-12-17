import { test } from "node:test";
import assert from "node:assert/strict";
import { Pokemon, type PokeApiMoveVersionDetail, type PokeApiPokemonResponse } from "../game/pokemon/Pokemon.ts";
import {
    buildMoveLearningIndex,
    classifyMoveLearningSources,
    filterMoveCatalog,
    getMoveLearningSources,
    learningSourcesForGeneration,
    LEARNING_METHOD_OPTIONS,
    type MoveLearningSource,
} from "../game/pokemon/moveLearningMethods.ts";

function detail(version: string, method = "machine", level = 0): PokeApiMoveVersionDetail {
    return {
        version_group: { name: version, url: "" },
        move_learn_method: { name: method, url: "" },
        level_learned_at: level,
    };
}

test("machine types are resolved using the move and exact version group", () => {
    const sources = classifyMoveLearningSources("surf", [
        detail("red-blue"),
        detail("x-y"),
        detail("sword-shield"),
        detail("brilliant-diamond-shining-pearl"),
        detail("scarlet-violet"),
    ]);
    assert.deepEqual(sources, [
        { method: "tm", generations: [8, 9] },
        { method: "hm", generations: [1, 6] },
        { method: "tr", generations: [8] },
    ]);
    assert.deepEqual(learningSourcesForGeneration(sources, 7), [
        { method: "hm", generations: [1, 6] },
    ]);
    assert.deepEqual(learningSourcesForGeneration(sources, 8), [
        { method: "tm", generations: [8] },
        { method: "hm", generations: [1, 6] },
        { method: "tr", generations: [8] },
    ]);
    assert.deepEqual(classifyMoveLearningSources("thunderbolt", [detail("red-blue")]), [
        { method: "tm", generations: [1] },
    ]);
    assert.deepEqual(classifyMoveLearningSources("fly", [detail("sword-shield")]), [
        { method: "tm", generations: [8] },
    ]);
});

test("multiple methods survive normalization and future generations do not leak", () => {
    const sources = classifyMoveLearningSources("thunderbolt", [
        detail("red-blue", "level-up", 26),
        detail("red-blue"),
        detail("yellow"),
        detail("crystal", "tutor"),
        detail("sword-shield"),
    ]);
    assert.deepEqual(sources, [
        { method: "level-up", generations: [1] },
        { method: "tm", generations: [1] },
        { method: "tr", generations: [8] },
        { method: "tutor", generations: [2] },
    ]);
    assert.deepEqual(learningSourcesForGeneration(sources, 1), [
        { method: "level-up", generations: [1] },
        { method: "tm", generations: [1] },
    ]);
    assert.deepEqual(classifyMoveLearningSources("surf", [detail("legends-za", "tutor")]), [
        { method: "tutor", generations: [9] },
    ]);
});

test("unknown methods and machines have no generic badge", () => {
    assert.deepEqual(classifyMoveLearningSources("not-a-known-move", [detail("x-y")]), []);
    assert.deepEqual(classifyMoveLearningSources("surf", [detail("unrecognized-version")]), []);
    assert.deepEqual(classifyMoveLearningSources("surf", [
        detail("scarlet-violet", "unrecognized-method"),
        detail("scarlet-violet"),
    ]), [{ method: "tm", generations: [9] }]);
    assert.deepEqual(learningSourcesForGeneration(undefined, 9), []);
    assert.deepEqual(learningSourcesForGeneration(
        classifyMoveLearningSources("surf", [detail("scarlet-violet")]), 8
    ), []);
    // Ignore stale generic tags from before the classifier was updated.
    assert.deepEqual(learningSourcesForGeneration([
        { method: "special", generations: [9] },
        { method: "machine", generations: [9] },
        { method: "unknown", generations: [9] },
        { method: "tm", generations: [9] },
    ] as MoveLearningSource[], 9), [{ method: "tm", generations: [9] }]);
    assert.equal(LEARNING_METHOD_OPTIONS.some(({ id }) => ["special", "machine", "unknown"].includes(id)), false);
});

test("classification keeps each identified acquisition method distinct", () => {
    assert.deepEqual(classifyMoveLearningSources("surf", [
        detail("yellow", "stadium-surfing-pikachu"),
        detail("x-y", "egg"),
        detail("sun-moon", "form-change"),
        detail("scarlet-violet", "evolution"),
        detail("legends-za", "reminder"),
        detail("legends-arceus", "train"),
        detail("colosseum", "colosseum-purification"),
        detail("xd", "xd-shadow"),
        detail("xd", "xd-purification"),
        detail("sun-moon", "zygarde-cube"),
    ]), [
        { method: "egg", generations: [6] },
        { method: "evolution", generations: [9] },
        { method: "event", generations: [1] },
        { method: "reminder", generations: [9] },
        { method: "train", generations: [8] },
        { method: "form-change", generations: [7] },
        { method: "colosseum-purification", generations: [3] },
        { method: "xd-shadow", generations: [3] },
        { method: "xd-purification", generations: [3] },
        { method: "zygarde-cube", generations: [7] },
    ]);
});

test("the method filter combines with search and never adds moves or duplicates multi-method moves", () => {
    const surf = { id: "surf", name: "surf" };
    const fly = { id: "fly", name: "fly" };
    const tackle = { id: "tackle", name: "tackle" };
    const moves = [surf, fly, tackle];
    const index = buildMoveLearningIndex([
        { ...surf, learningSources: classifyMoveLearningSources("surf", [detail("red-blue"), detail("scarlet-violet")]) },
        { ...fly, learningSources: classifyMoveLearningSources("fly", [detail("sword-shield")]) },
        tackle,
        { name: "protect", learningSources: classifyMoveLearningSources("protect", [detail("scarlet-violet")]) },
    ], 9);
    assert.deepEqual(filterMoveCatalog(moves, index, "all", ""), moves);
    assert.deepEqual(filterMoveCatalog(moves, index, "hm", ""), [surf]);
    assert.deepEqual(filterMoveCatalog(moves, index, "tm", "  SURF "), [surf]);
    assert.deepEqual(filterMoveCatalog(moves, index, "tm", "fly"), [fly]);
    assert.deepEqual(filterMoveCatalog(moves, index, "tm", "protect"), []);
    assert.deepEqual(getMoveLearningSources(index, "tackle"), []);
    assert.deepEqual(getMoveLearningSources(index, "missing"), []);
    assert.deepEqual(filterMoveCatalog(moves, index, "all", "tackle"), [tackle]);
    assert.deepEqual(filterMoveCatalog(moves, index, "reminder", ""), []);
    const otherSpecies = buildMoveLearningIndex([
        { ...surf, learningSources: classifyMoveLearningSources("surf", [detail("x-y", "tutor")]) },
    ], 9);
    assert.deepEqual(getMoveLearningSources(otherSpecies, "surf"), [{ method: "tutor", generations: [6] }]);
    assert.deepEqual(filterMoveCatalog(moves, otherSpecies, "hm", ""), []);
});

test("Pokemon keeps its existing summary and the full method-generation history", () => {
    const pokemon = new Pokemon({
        id: 1,
        name: "example",
        types: [],
        abilities: [],
        stats: { hp: 1, attack: 1, defense: 1, specialAttack: 1, specialDefense: 1, speed: 1 },
        sprites: { front_default: "" } as PokeApiPokemonResponse["sprites"],
        moves: [{
            move: { name: "surf", url: "" },
            version_group_details: [
                detail("red-blue"),
                detail("scarlet-violet", "level-up", 25),
                detail("scarlet-violet"),
            ],
        }, {
            move: { name: "unknown", url: "" },
            version_group_details: [],
        }],
    });
    assert.equal(pokemon.moves[0].name, "surf");
    assert.equal(pokemon.moves[0].learnMethod, "machine");
    assert.deepEqual(pokemon.moves[0].learningSources, [
        { method: "level-up", generations: [9] },
        { method: "tm", generations: [9] },
        { method: "hm", generations: [1] },
    ]);
    assert.deepEqual(pokemon.moves[1].learningSources, []);
});
