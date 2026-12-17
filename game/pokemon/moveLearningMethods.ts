import type { PokeApiMoveVersionDetail } from "./Pokemon";
import {
    MACHINE_GROUPS,
    VERSION_GROUP_GENERATIONS,
    type MachineLearningType,
} from "./machineLearningData.ts";

export const LEARNING_METHOD_OPTIONS = [
    { id: "level-up", label: "Por nível" },
    { id: "tm", label: "TM" },
    { id: "hm", label: "HM" },
    { id: "tr", label: "TR" },
    { id: "tutor", label: "Tutor" },
    { id: "egg", label: "Egg Move" },
    { id: "evolution", label: "Evolução" },
    { id: "event", label: "Evento" },
    { id: "reminder", label: "Reaprendizado" },
    { id: "train", label: "Treinamento" },
    { id: "form-change", label: "Mudança de forma" },
    { id: "colosseum-purification", label: "Purificação (Colosseum)" },
    { id: "xd-shadow", label: "Pokémon Shadow (XD)" },
    { id: "xd-purification", label: "Purificação (XD)" },
    { id: "zygarde-cube", label: "Cubo Zygarde" },
] as const;

export type LearningMethod = typeof LEARNING_METHOD_OPTIONS[number]["id"];
export type LearningMethodFilter = "all" | LearningMethod;

export interface MoveLearningSource {
    method: LearningMethod;
    generations: number[];
}

export interface MoveWithLearningSources {
    name: string;
    learningSources?: readonly MoveLearningSource[];
}

const MACHINE_TYPES: readonly MachineLearningType[] = ["tm", "hm", "tr"];
const machineGroups = new Map<string, Map<MachineLearningType, Set<string>>>();

for (const group of MACHINE_GROUPS) {
    const machines = new Map<MachineLearningType, Set<string>>();
    for (const type of MACHINE_TYPES) {
        if (group[type]) machines.set(type, new Set(group[type].split(" ")));
    }
    for (const versionGroup of group.versionGroups) {
        machineGroups.set(versionGroup, machines);
    }
}

// Pokémon names in the catalog come from PokéAPI. Keep the same key when the
// move details loader changes casing or displays a name with spaces instead.
function moveKey(name: string): string {
    return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function classifyMethod(
    name: string,
    versionGroup: string,
    method: string
): LearningMethod[] {
    switch (method) {
        case "machine": {
            const machines = machineGroups.get(versionGroup);
            // Unresolved machines get no badge, rather than a guessed TM/HM/TR.
            return MACHINE_TYPES.filter(type => machines?.get(type)?.has(moveKey(name)));
        }
        case "level-up":
        case "tutor":
        case "egg":
        case "evolution":
            return [method];
        case "light-ball-egg":
            return ["egg"];
        case "stadium-surfing-pikachu":
        case "event":
            return ["event"];
        case "form-change":
        case "colosseum-purification":
        case "xd-shadow":
        case "xd-purification":
        case "zygarde-cube":
        case "train":
        case "reminder":
            return [method];
        default:
            return [];
    }
}

// Retain all method/generation combinations, not just the last API detail.
// This is species-specific metadata, not a move-wide property.
export function classifyMoveLearningSources(
    name: string,
    details: readonly PokeApiMoveVersionDetail[]
): MoveLearningSource[] {
    const byMethod = new Map<LearningMethod, Set<number>>();

    for (const detail of details) {
        const versionGroup = detail.version_group.name;
        const generation = VERSION_GROUP_GENERATIONS[versionGroup];
        if (!Number.isInteger(generation) || generation < 1) continue;

        for (const method of classifyMethod(name, versionGroup, detail.move_learn_method.name)) {
            const generations = byMethod.get(method) ?? new Set<number>();
            generations.add(generation);
            byMethod.set(method, generations);
        }
    }

    return LEARNING_METHOD_OPTIONS.flatMap(({ id }) => {
        const generations = byMethod.get(id);
        return generations ? [{ method: id, generations: Array.from(generations).sort((a, b) => a - b) }] : [];
    });
}

const NO_LEARNING_SOURCES: readonly MoveLearningSource[] = [];
const KNOWN_LEARNING_METHODS = new Set<string>(LEARNING_METHOD_OPTIONS.map(option => option.id));

export function learningSourcesForGeneration(
    sources: readonly MoveLearningSource[] | undefined,
    generation: number
): readonly MoveLearningSource[] {
    return (sources ?? []).flatMap(source => {
        if (!KNOWN_LEARNING_METHODS.has(source.method)) return [];
        const generations = source.generations.filter(sourceGeneration => sourceGeneration <= generation);
        return generations.length > 0 ? [{ ...source, generations }] : [];
    });
}

export function buildMoveLearningIndex(
    moves: readonly MoveWithLearningSources[],
    generation: number
): ReadonlyMap<string, readonly MoveLearningSource[]> {
    return new Map(moves.map(move => [
        moveKey(move.name),
        learningSourcesForGeneration(move.learningSources, generation),
    ]));
}

export function getMoveLearningSources(
    index: ReadonlyMap<string, readonly MoveLearningSource[]>,
    name: string
): readonly MoveLearningSource[] {
    return index.get(moveKey(name)) ?? NO_LEARNING_SOURCES;
}

export function filterMoveCatalog<T extends { name: string; id: string }>(
    moves: readonly T[],
    index: ReadonlyMap<string, readonly MoveLearningSource[]>,
    filter: LearningMethodFilter,
    search: string
): T[] {
    const query = search.trim().toLowerCase();
    return moves.filter(move =>
        (!query || move.name.toLowerCase().includes(query) || move.id.toLowerCase().includes(query)) &&
        (filter === "all" || getMoveLearningSources(index, move.name).some(source => source.method === filter))
    );
}

export function learningMethodLabel(method: LearningMethod): string {
    return LEARNING_METHOD_OPTIONS.find(option => option.id === method)?.label ?? method;
}
