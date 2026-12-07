import type { PokemonMoveOption } from "../PokemonActionModal";
import { extractBattleMoveMetadata } from "@/game/battle/moveMetadata";

interface PokeApiFlavorEntry {
    flavor_text: string;
    language: {
        name: string;
    };
}

interface PokeApiMoveResponse {
    type: {
        name: string;
    };
    power: number;
    accuracy: number;
    damage_class: {
        name: string;
    };
    priority: number;
    flavor_text_entries: PokeApiFlavorEntry[];
}

const moveCache = new Map<string, PokemonMoveOption>();

function normalizeMoveSlug(name: string): string {
    return name
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/\s+/g, "-");
}

function cleanApiText(text: string): string {
    const cleaned = text.replace(/[\n\f\r]+/g, " ").replace(/\s+/g, " ").trim();
    return cleaned.length > 0 ? cleaned : "";
}

function positiveOrZero(value: unknown): number {
    if (typeof value !== "number" || Number.isNaN(value) || value <= 0) {
        return 0;
    }
    return value;
}

function resolveMoveType(
    apiTypeName: string,
    currentType: string,
    cachedType: string
): string {
    const cleanApi = apiTypeName.trim().toLowerCase();
    if (cleanApi.length > 0) return cleanApi;

    const cleanCached = cachedType.trim().toLowerCase();
    if (cleanCached.length > 0) return cleanCached;

    const cleanCurrent = currentType.trim().toLowerCase();
    return cleanCurrent.length > 0 ? cleanCurrent : "normal";
}

function resolveMoveCategory(
    apiCategoryName: string,
    currentCategory: string,
    cachedCategory: string
): string {
    const cleanApi = apiCategoryName.trim().toLowerCase();
    if (cleanApi.length > 0) return cleanApi;

    const cleanCached = cachedCategory.trim().toLowerCase();
    if (cleanCached.length > 0) return cleanCached;

    const cleanCurrent = currentCategory.trim().toLowerCase();
    return cleanCurrent.length > 0 ? cleanCurrent : "physical";
}

function resolveNumericStat(
    apiValue: number,
    currentValue: number,
    cachedValue: number
): number {
    if (typeof apiValue === "number" && !Number.isNaN(apiValue) && apiValue > 0) {
        return apiValue;
    }
    if (
        typeof cachedValue === "number" &&
        !Number.isNaN(cachedValue) &&
        cachedValue > 0
    ) {
        return cachedValue;
    }
    if (
        typeof currentValue === "number" &&
        !Number.isNaN(currentValue) &&
        currentValue > 0
    ) {
        return currentValue;
    }
    return 0;
}

function resolveDescription(
    currentDescription: string,
    apiDescription: string,
    cachedDescription: string
): string {
    if (currentDescription.trim().length > 0) return currentDescription;
    if (apiDescription.trim().length > 0) return apiDescription;
    if (cachedDescription.trim().length > 0) return cachedDescription;
    return "";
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
                    type: resolveMoveType("", move.type, cached.type),
                    category: resolveMoveCategory("", move.category, cached.category),
                    description: resolveDescription(
                        move.description,
                        "",
                        cached.description
                    ),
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

                const rawJson = (await res.json()) as Record<string, unknown>;
                const rawType =
                    typeof rawJson.type === "object" && rawJson.type !== null
                        ? rawJson.type
                        : {};
                const rawDamageClass =
                    typeof rawJson.damage_class === "object" &&
                    rawJson.damage_class !== null
                        ? rawJson.damage_class
                        : {};
                const rawFlavorEntries = Array.isArray(rawJson.flavor_text_entries)
                    ? rawJson.flavor_text_entries
                    : [];

                const entries: PokeApiFlavorEntry[] = rawFlavorEntries.map((item) => {
                    const entry =
                        typeof item === "object" && item !== null ? item : {};
                    const lang =
                        typeof (entry as Record<string, unknown>).language === "object" &&
                        (entry as Record<string, unknown>).language !== null
                            ? ((entry as Record<string, unknown>).language as Record<
                                  string,
                                  unknown
                              >)
                            : {};
                    return {
                        flavor_text:
                            typeof (entry as Record<string, unknown>).flavor_text ===
                            "string"
                                ? String((entry as Record<string, unknown>).flavor_text)
                                : "",
                        language: {
                            name: typeof lang.name === "string" ? lang.name : "",
                        },
                    };
                });

                const data: PokeApiMoveResponse = {
                    type: {
                        name:
                            typeof (rawType as Record<string, unknown>).name === "string"
                                ? String((rawType as Record<string, unknown>).name)
                                : "",
                    },
                    power:
                        typeof rawJson.power === "number" && !Number.isNaN(rawJson.power)
                            ? rawJson.power
                            : 0,
                    accuracy:
                        typeof rawJson.accuracy === "number" &&
                        !Number.isNaN(rawJson.accuracy)
                            ? rawJson.accuracy
                            : 0,
                    damage_class: {
                        name:
                            typeof (rawDamageClass as Record<string, unknown>).name ===
                            "string"
                                ? String((rawDamageClass as Record<string, unknown>).name)
                                : "",
                    },
                    priority:
                        typeof rawJson.priority === "number" &&
                        !Number.isNaN(rawJson.priority)
                            ? rawJson.priority
                            : 0,
                    flavor_text_entries: entries,
                };

                const ptEntry = [...entries]
                    .reverse()
                    .find(
                        (entry) =>
                            entry.language.name === "pt" ||
                            entry.language.name === "pt-BR"
                    );
                const enEntry = [...entries]
                    .reverse()
                    .find((entry) => entry.language.name === "en");

                const apiDescription = cleanApiText(
                    ptEntry
                        ? ptEntry.flavor_text
                        : enEntry
                          ? enEntry.flavor_text
                          : ""
                );
                const metadata = extractBattleMoveMetadata(data);

                const details = {
                    type: resolveMoveType(data.type.name, move.type, ""),
                    power: resolveNumericStat(
                        positiveOrZero(data.power),
                        positiveOrZero(move.power),
                        0
                    ),
                    accuracy: resolveNumericStat(
                        positiveOrZero(data.accuracy),
                        positiveOrZero(move.accuracy),
                        0
                    ),
                    category: resolveMoveCategory(
                        data.damage_class.name,
                        move.category,
                        ""
                    ),
                    priority:
                        typeof metadata.priority === "number"
                            ? metadata.priority
                            : data.priority,
                    description: resolveDescription(move.description, apiDescription, ""),
                };

                const enriched: PokemonMoveOption = {
                    ...move,
                    ...metadata,
                    ...details,
                } as PokemonMoveOption;

                moveCache.set(slug, enriched);
                return enriched;
            } catch (error) {
                console.warn(`Não foi possível carregar os dados de ${move.name}.`, error);
                return move;
            }
        })
    );
}