import { Dex } from "@pkmn/sim";

export type TerrainFilter = "all" | "changes" | "interacts";

export interface MoveTerrainEffect {
    kind: Exclude<TerrainFilter, "all">;
    label: string;
}

export const TERRAIN_FILTER_OPTIONS: readonly { id: TerrainFilter; label: string }[] = [
    { id: "all", label: "Todos os golpes" },
    { id: "changes", label: "Altera o terreno" },
    { id: "interacts", label: "Interage com o terreno" },
];

const TERRAIN_LABELS: Readonly<Record<string, string>> = {
    grassyterrain: "Cria terreno de grama",
    electricterrain: "Cria terreno elétrico",
    mistyterrain: "Cria terreno de névoa",
    psychicterrain: "Cria terreno psíquico",
};

// Some special moves set/clear terrain through simulator callbacks rather
// than the Move.terrain property. The Dex still determines availability.
const CALLBACK_TERRAIN_SETTERS: Readonly<Record<string, string>> = {
    genesissupernova: "psychicterrain",
    maxlightning: "electricterrain",
    maxovergrowth: "grassyterrain",
    maxstarfall: "mistyterrain",
    maxmindstorm: "psychicterrain",
};

const TERRAIN_REMOVERS: Readonly<Record<string, number>> = {
    defog: 8,
    splinteredstormshards: 7,
    steelroller: 8,
    gmaxwindrage: 8,
    icespinner: 9,
};

// Explicit move interactions, not general damage/status changes caused by
// terrain and not visual effects such as waves or a shaking battlefield.
const TERRAIN_INTERACTIONS: Readonly<Record<string, string>> = {
    terrainpulse: "Tipo e potência variam conforme o terreno",
    expandingforce: "Potência e alcance aumentam no terreno psíquico",
    grassyglide: "Recebe prioridade no terreno de grama",
    risingvoltage: "Potência aumenta contra alvos no terreno elétrico",
    mistyexplosion: "Potência aumenta no terreno de névoa",
    psyblade: "Potência aumenta no terreno elétrico",
    camouflage: "Tipo do usuário varia conforme o terreno",
    naturepower: "Golpe executado varia conforme o terreno",
    secretpower: "Efeito secundário varia conforme o terreno",
    earthquake: "Dano reduzido no terreno de grama",
    bulldoze: "Dano reduzido no terreno de grama",
    magnitude: "Dano reduzido no terreno de grama",
};

export function getMoveTerrainEffect(
    moveName: string,
    generation: number
): MoveTerrainEffect | undefined {
    // Persistent battle terrains were introduced in generation 6.
    if (generation < 6) return undefined;

    const move = Dex.forGen(generation).moves.get(moveName);
    if (!move.exists || move.gen > generation || move.isNonstandard) return undefined;

    const terrain = move.terrain || CALLBACK_TERRAIN_SETTERS[move.id];
    const terrainLabel = terrain ? TERRAIN_LABELS[terrain] : undefined;
    if (terrainLabel) return { kind: "changes", label: terrainLabel };

    const removalGeneration = TERRAIN_REMOVERS[move.id];
    if (removalGeneration !== undefined && generation >= removalGeneration) {
        return { kind: "changes", label: "Remove o terreno ativo" };
    }

    const interaction = TERRAIN_INTERACTIONS[move.id];
    if (interaction) return { kind: "interacts", label: interaction };

    return undefined;
}

// Work only with the already-legal candidate list. The filter cannot add a
// move, change its battle effects or affect the selected moveset.
export function filterMovesByTerrain<T extends { name: string }>(
    moves: readonly T[],
    generation: number,
    filter: TerrainFilter
): T[] {
    return moves.filter(move =>
        filter === "all" || getMoveTerrainEffect(move.name, generation)?.kind === filter
    );
}
