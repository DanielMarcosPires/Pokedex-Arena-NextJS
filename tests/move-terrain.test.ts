import { test } from "node:test";
import assert from "node:assert/strict";
import { filterMovesByTerrain, getMoveTerrainEffect } from "../game/battle/simulator/moveTerrain.ts";
import { buildMoveLearningIndex, filterMoveCatalog } from "../game/pokemon/moveLearningMethods.ts";

test("terrain creation is resolved from the simulator's move terrain property", () => {
    assert.deepEqual(getMoveTerrainEffect("grassy-terrain", 9), {
        kind: "changes", label: "Cria terreno de grama",
    });
    assert.equal(getMoveTerrainEffect("Electric Terrain", 6)?.kind, "changes");
    assert.equal(getMoveTerrainEffect("Misty Terrain", 6)?.kind, "changes");
    assert.equal(getMoveTerrainEffect("Psychic Terrain", 6), undefined);
    assert.equal(getMoveTerrainEffect("Psychic Terrain", 7)?.kind, "changes");
    assert.equal(getMoveTerrainEffect("Grassy Terrain", 5), undefined);
});

test("terrain removal distinguishes generation-specific effects", () => {
    assert.equal(getMoveTerrainEffect("Defog", 7), undefined);
    assert.deepEqual(getMoveTerrainEffect("Defog", 8), {
        kind: "changes", label: "Remove o terreno ativo",
    });
    assert.equal(getMoveTerrainEffect("Ice Spinner", 8), undefined);
    assert.equal(getMoveTerrainEffect("Ice Spinner", 9)?.kind, "changes");
    assert.equal(getMoveTerrainEffect("Steel Roller", 8)?.kind, "changes");
});

test("interacting with terrain is not the same as creating or removing it", () => {
    assert.equal(getMoveTerrainEffect("Terrain Pulse", 9)?.kind, "interacts");
    assert.equal(getMoveTerrainEffect("Grassy Glide", 9)?.kind, "interacts");
    assert.equal(getMoveTerrainEffect("Earthquake", 9)?.kind, "interacts");
    assert.equal(getMoveTerrainEffect("Earthquake", 5), undefined);
    assert.equal(getMoveTerrainEffect("Psyblade", 9)?.kind, "interacts");
    assert.equal(getMoveTerrainEffect("Surf", 9), undefined);
    assert.equal(getMoveTerrainEffect("Swords Dance", 9), undefined);
    assert.equal(getMoveTerrainEffect("not a real terrain move", 9), undefined);
});

test("terrain filtering hides ordinary moves and composes with learning methods and search", () => {
    const moves = [
        { id: "swords-dance", name: "swords-dance" },
        { id: "grassy-terrain", name: "grassy-terrain" },
        { id: "terrain-pulse", name: "terrain-pulse" },
        { id: "ice-spinner", name: "ice-spinner" },
    ];
    assert.deepEqual(filterMovesByTerrain(moves, 9, "all"), moves);
    assert.deepEqual(filterMovesByTerrain(moves, 9, "changes"), [moves[1], moves[3]]);
    assert.deepEqual(filterMovesByTerrain(moves, 9, "interacts"), [moves[2]]);
    assert.deepEqual(filterMovesByTerrain([moves[0]], 9, "changes"), []);

    const index = buildMoveLearningIndex([
        { ...moves[1], learningSources: [{ method: "tm", generations: [9] }] },
        { ...moves[2], learningSources: [{ method: "tutor", generations: [8] }] },
        { ...moves[3], learningSources: [{ method: "tm", generations: [9] }] },
    ], 9);
    const byMethod = filterMoveCatalog(moves, index, "tm", "terr");
    assert.deepEqual(filterMovesByTerrain(byMethod, 9, "changes"), [moves[1]]);
    assert.deepEqual(filterMovesByTerrain(byMethod, 9, "interacts"), []);
});
