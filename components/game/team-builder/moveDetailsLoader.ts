import type { PokemonMoveOption } from "./PokemonActionModal";
import { extractBattleMoveMetadata } from "@/game/battle/moveMetadata";

const moveCache = new Map<string, Omit<PokemonMoveOption, "id" | "name">>();

function normalizeMoveSlug(name: string): string {
    return name
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/\s+/g, "-");
}

function cleanApiText(text?: string): string | undefined {
    if (!text) return undefined;
    const cleaned = text.replace(/[\n\f\r]+/g, " ").replace(/\s+/g, " ").trim();
    return cleaned || undefined;
}

export async function enrichMovesWithApiDetails(
    moves: PokemonMoveOption[]
): Promise<PokemonMoveOption[]> {
    return Promise.all(
        moves.map(async (move) => {
            const slug = normalizeMoveSlug(move.name);
            const cached = moveCache.get(slug);

            if (cached) {
                return {
                    ...move,
                    ...cached,
                    type: cached.type ?? move.type ?? "normal",
                    category: cached.category ?? move.category,
                    description: move.description ?? cached.description,
                };
            }

            try {
                const res = await fetch(
                    `https://pokeapi.co/api/v2/move/${encodeURIComponent(slug)}`
                );
                if (!res.ok) {
                    console.warn(
                        `Não foi possível carregar os dados de ${move.name}: HTTP ${res.status}.`
                    );
                    return move;
                }

                const data = (await res.json()) as {
                    type?: { name?: string };
                    power?: number | null;
                    accuracy?: number | null;
                    damage_class?: { name?: string };
                    priority?: number | null;
                    flavor_text_entries?: Array<{
                        flavor_text?: string;
                        language?: { name?: string };
                    }>;
                };

                const entries = data.flavor_text_entries ?? [];
                const ptEntry = [...entries]
                    .reverse()
                    .find(
                        (entry) =>
                            entry.language?.name === "pt" ||
                            entry.language?.name === "pt-BR"
                    );
                const enEntry = [...entries]
                    .reverse()
                    .find((entry) => entry.language?.name === "en");

                const apiDescription = cleanApiText(
                    ptEntry?.flavor_text ?? enEntry?.flavor_text
                );
                const metadata = extractBattleMoveMetadata(data);

                const details: Omit<PokemonMoveOption, "id" | "name"> = {
                    ...metadata,
                    type: data.type?.name?.toLowerCase() ?? move.type ?? "normal",
                    power:
                        typeof data.power === "number"
                            ? data.power
                            : move.power ?? null,
                    accuracy:
                        typeof data.accuracy === "number"
                            ? data.accuracy
                            : move.accuracy ?? null,
                    category:
                        data.damage_class?.name?.toLowerCase() ?? move.category,
                    priority: metadata.priority ?? data.priority ?? move.priority,
                    description: move.description ?? apiDescription,
                };

                moveCache.set(slug, details);
                return {
                    ...move,
                    ...details,
                };
            } catch (error) {
                console.warn(`Não foi possível carregar os dados de ${move.name}.`, error);
                return move;
            }
        })
    );
}