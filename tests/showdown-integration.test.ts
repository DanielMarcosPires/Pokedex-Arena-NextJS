import { test } from "node:test";
import assert from "node:assert/strict";
import { BattleStreams } from "@pkmn/sim";

function team(species: string[]) {
    return species.map(name => ({
        name, species: name, ability: "Pressure", item: "",
        moves: ["protect", "tackle"], level: 50, nature: "Serious",
        evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
        ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31 },
    }));
}

async function setup() {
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
            '>player p1 ' + JSON.stringify({ name: "Owner", team: team(["Mewtwo", "Lugia", "Mew"]) }),
            '>player p2 ' + JSON.stringify({ name: "Guest", team: team(["Zapdos", "Articuno", "Moltres"]) }),
        ].join("\n"));
        await Promise.all([until(p1, c => c.includes('"teamPreview":true')), until(p2, c => c.includes('"teamPreview":true'))]);
        await streams.p1.write("team 123");
        await streams.p2.write("team 123");
        await Promise.all([request(p1), request(p2)]);
        return { stream, streams, p1, p2, until };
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
