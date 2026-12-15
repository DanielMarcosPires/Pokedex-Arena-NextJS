import { test } from "node:test";
import assert from "node:assert/strict";
import { createInitialChoices, getRequestKind, isLockedMoveRequest } from "../game/battle/turn/requestChoices.ts";
import { BattleStreams } from "@pkmn/sim";

function team(species: string[]) {
    return species.map(name => ({
        name, species: name, ability: "Pressure", item: "",
        moves: ["protect", "tackle"], level: 50, nature: "Serious",
        evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
        ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31 },
    }));
}

async function setup(ownerTeam = team(["Mewtwo", "Lugia", "Mew"]), guestTeam = team(["Zapdos", "Articuno", "Moltres"])) {
    const stream = new BattleStreams.BattleStream({ keepAlive: true });
    const streams = BattleStreams.getPlayerStreams(stream);
    const p1 = streams.p1[Symbol.asyncIterator]();
    const p2 = streams.p2[Symbol.asyncIterator]();
    async function until(iterator: AsyncIterator<string>, predicate: (chunk: string) => boolean) {
        for (;;) {
            const next = await iterator.next();
            assert.equal(next.done, false, "Simulator stream ended unexpectedly");
            if (predicate(next.value)) return next.value;
        }
    }
    const request = (iterator: AsyncIterator<string>) => until(iterator, chunk => chunk.split("\n").some(line => {
        if (!line.startsWith("|request|")) return false;
        const data = JSON.parse(line.slice(9));
        return Boolean(data?.active?.length);
    }));
    try {
        await streams.omniscient.write([
            '>start ' + JSON.stringify({ formatid: "gen9doublescustomgame", seed: [1, 2, 3, 4] }),
            '>player p1 ' + JSON.stringify({ name: "Owner", team: ownerTeam }),
            '>player p2 ' + JSON.stringify({ name: "Guest", team: guestTeam }),
        ].join("\n"));
        await Promise.all([until(p1, c => c.includes('"teamPreview":true')), until(p2, c => c.includes('"teamPreview":true'))]);
        await streams.p1.write("team " + ownerTeam.map((_, i) => i + 1).join(""));
        await streams.p2.write("team " + guestTeam.map((_, i) => i + 1).join(""));
        const [initial] = await Promise.all([request(p1), request(p2)]);
        return { stream, streams, p1, p2, until, initial, request };
    } catch (error) {
        stream.destroy();
        throw error;
    }
}

for (const first of ["p1", "p2"] as const) {
    test("doubles resolves when " + first + " submits first", { timeout: 5000 }, async () => {
        const { stream, streams, p1, until } = await setup();
        try {
            const second = first === "p1" ? "p2" : "p1";
            await streams[first].write("move 1, move 1");
            await streams[second].write("move 1, move 1");
            const chunk = await until(p1, c => c.includes("|turn|2"));
            assert.match(chunk, /\|turn\|2/);
        } finally { stream.destroy(); }
    });
}

test("invalid guest choice can be retried without resubmitting owner choice", { timeout: 5000 }, async () => {
    const { stream, streams, p1, p2, until } = await setup();
    try {
        await streams.p1.write("move 1, move 1");
        await streams.p2.write("move 99, move 1");
        const error = await until(p2, c => c.includes("|error|"));
        assert.match(error, /\|error\|/);
        await streams.p2.write("move 1, move 1");
        assert.match(await until(p1, c => c.includes("|turn|2")), /\|turn\|2/);
    } finally { stream.destroy(); }
});

function explosionTeam(reserves: number, simultaneous: boolean) {
    const members = team(["Golem", "Metagross", ...["Mew", "Lugia"].slice(0, reserves)]);
    return members.map((member, index) => ({
        ...member,
        moves: index === 0 || (index === 1 && simultaneous) ? ["explosion"] : ["protect"],
        ability: "Pressure",
    }));
}

for (const scenario of [
    { reserves: 1, simultaneous: false, flags: [true, false], choice: "switch 3, pass" },
    { reserves: 2, simultaneous: true, flags: [true, true], choice: "switch 3, switch 4" },
    { reserves: 1, simultaneous: true, flags: [true, true], choice: "switch 3, pass" },
]) {
    test("forced replacements: " + JSON.stringify(scenario), { timeout: 5000 }, async () => {
        // Ghost opponents are immune to Explosion. The second exploder is
        // also a Ghost so it survives its partner's Explosion.
        const owner = explosionTeam(scenario.reserves, scenario.simultaneous);
        owner[1] = { ...owner[1], name: "Gengar", species: "Gengar" };
        const { stream, streams, p1, until } = await setup(owner, team(["Gengar", "Dusclops"]));
        try {
            await streams.p1.write("move 1, move 1");
            await streams.p2.write("move 1, move 1");
            const chunk = await until(p1, c => c.includes('"forceSwitch"') || c.includes("|win|"));
            assert.doesNotMatch(chunk, /\|win\|/);
            const line = chunk.split("\n").find(l => l.startsWith("|request|"));
            assert.ok(line);
            assert.deepEqual(JSON.parse(line.slice(9)).forceSwitch, scenario.flags);
            const replacement = JSON.parse(line.slice(9));
            assert.equal(getRequestKind(replacement), "switch");
            assert.deepEqual(createInitialChoices(replacement),
                scenario.choice.split(", ").map(choice => choice === "pass" ? "pass" : ""));
            await streams.p1.write(scenario.choice);
            assert.match(await until(p1, c => c.includes("|turn|2")), /\|turn\|2/);
            if (scenario.simultaneous && scenario.reserves === 1) {
                const next = readMoveRequest(await until(p1, c => c.includes('"active":[')));
                assert.equal(getRequestKind(next), "move");
                assert.deepEqual(createInitialChoices(next), ["", "pass"]);
                await streams.p1.write("move 1, pass");
                await streams.p2.write("move 1, move 1");
                await until(p1, c => c.includes("|turn|3"));
            }
        } finally { stream.destroy(); }
    });
}

test("victory occurs when the entire owner team faints", { timeout: 5000 }, async () => {
    const owner = explosionTeam(0, true);
    owner[1] = { ...owner[1], name: "Gengar", species: "Gengar" };
    const { stream, streams, p1, until } = await setup(owner, team(["Gengar", "Dusclops"]));
    try {
        await streams.p1.write("move 1, move 1");
        await streams.p2.write("move 1, move 1");
        assert.match(await until(p1, c => c.includes("|win|")), /\|win\|Guest/);
    } finally { stream.destroy(); }
});

function readMoveRequest(chunk: string) {
    const line = chunk.split("\n").find(l => l.startsWith("|request|"));
    assert.ok(line);
    return JSON.parse(line.slice(9));
}

test("Fly chooses a target only on takeoff in doubles", { timeout: 5000 }, async () => {
    const owner = team(["Lugia", "Mew"]);
    owner[0].moves = ["fly"];
    const { stream, streams, p1, initial, request, until } = await setup(owner);
    try {
        const first = readMoveRequest(initial).active[0].moves;
        assert.equal(first[0].target, "any");
        assert.equal(isLockedMoveRequest(first), false);
        await streams.p1.write("move 1 2, move 1");
        await streams.p2.write("move 1, move 1");
        const second = readMoveRequest(await request(p1)).active[0].moves;
        assert.equal(second[0].id, "fly");
        assert.equal(isLockedMoveRequest(second), true);
        await streams.p1.write("move 1, move 1");
        await streams.p2.write("move 2 2, move 2 2");
        assert.match(await until(p1, c => c.includes("|turn|3")), /\|move\|p1a: Lugia\|Fly\|p2b: Articuno/);
    } finally { stream.destroy(); }
});

test("the last active survivor can attack with a fainted partner and no bench", { timeout: 5000 }, async () => {
    const { stream, streams, p1, request, until } = await setup(explosionTeam(0, false), team(["Gengar", "Dusclops"]));
    try {
        await streams.p1.write("move 1, move 1");
        await streams.p2.write("move 1, move 1");
        const next = readMoveRequest(await request(p1));
        assert.equal(getRequestKind(next), "move");
        assert.deepEqual(createInitialChoices(next), ["pass", ""]);
        await streams.p1.write("pass, move 1");
        await streams.p2.write("move 1, move 1");
        await until(p1, c => c.includes("|turn|3"));
    } finally { stream.destroy(); }
});
