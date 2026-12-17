// Rebuild the compact lookup from public PokéAPI CSV data (no npm dependencies).
// npm run generate:machine-learning-data -- <pokeapi commit sha>
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const revision = process.argv[2] ?? "8ad646541e6b13fd4a51734ea7444bfd4da224be";
if (!/^[0-9a-f]{40}$/i.test(revision)) throw new Error("Use a full PokéAPI commit SHA.");
const base = `https://raw.githubusercontent.com/PokeAPI/pokeapi/${revision}/data/v2/csv`;

async function rows(file) {
    const localDir = process.env.POKEAPI_CSV_DIR;
    let csv;
    if (localDir) {
        csv = await readFile(join(localDir, file), "utf8");
    } else {
        const response = await fetch(`${base}/${file}`);
        if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
        csv = await response.text();
    }
    // These tables only need numeric IDs and unquoted identifiers.
    return csv.trim().split(/\r?\n/).slice(1).map(line => line.split(","));
}

const [machineRows, itemRows, moveRows, versionRows] = await Promise.all(
    ["machines.csv", "items.csv", "moves.csv", "version_groups.csv"].map(rows)
);
const items = new Map(itemRows.map(([id, name]) => [id, name]));
const moves = new Map(moveRows.map(([id, name]) => [id, name]));
const versions = new Map(versionRows.map(([id, name, gen]) => [id, { name, gen: Number(gen) }]));
const byVersion = new Map();

for (const [, versionId, itemId, moveId] of machineRows) {
    const version = versions.get(versionId);
    const move = moves.get(moveId);
    const type = items.get(itemId)?.match(/^(tm|hm|tr)\d+$/)?.[1];
    if (!version || !move || !type) {
        throw new Error(`Unrecognized machine record: ${versionId}, ${itemId}, ${moveId}`);
    }
    const entry = byVersion.get(version.name) ?? {};
    (entry[type] ??= new Set()).add(move);
    byVersion.set(version.name, entry);
}

const generations = Object.fromEntries([...versions.values()].map(({ name, gen }) => [name, gen]));
const unique = new Map();
for (const name of Object.keys(generations)) {
    const entry = byVersion.get(name);
    if (!entry) continue;
    const packed = Object.fromEntries(Object.keys(entry).sort().map(type => [
        type, [...entry[type]].sort().join(" "),
    ]));
    const key = JSON.stringify(packed);
    const group = unique.get(key) ?? { versionGroups: [], ...packed };
    group.versionGroups.push(name);
    unique.set(key, group);
}

const groups = [...unique.values()].map(group => [
    "    {",
    `        versionGroups: ${JSON.stringify(group.versionGroups)},`,
    ...["tm", "hm", "tr"].filter(type => group[type]).map(type =>
        `        ${type}: ${JSON.stringify(group[type])},`
    ),
    "    },",
].join("\n")).join("\n");

const output = `// Generated from the PokéAPI CSV tables machines.csv, items.csv, moves.csv and
// version_groups.csv at revision ${revision}.
// Source: https://github.com/PokeAPI/pokeapi/tree/${revision}/data/v2/csv
// Join machine item identifiers (tmNN, hmNN, trNN) to move and version-group
// identifiers. Identical machine lists are shared between version groups.
// Regenerate with npm run generate:machine-learning-data -- <pokeapi commit sha>.

export const VERSION_GROUP_GENERATIONS: Readonly<Record<string, number>> = ${JSON.stringify(generations, null, 4)};

export type MachineLearningType = "tm" | "hm" | "tr";

interface MachineGroup {
    versionGroups: readonly string[];
    tm?: string;
    hm?: string;
    tr?: string;
}

export const MACHINE_GROUPS: readonly MachineGroup[] = [
${groups}
];
`;

await writeFile(new URL("../game/pokemon/machineLearningData.ts", import.meta.url), output, "utf8");
