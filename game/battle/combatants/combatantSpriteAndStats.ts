function extractStringUrl(value: unknown): string {
    if (typeof value !== "string") return "";
    const trimmed = value.trim();
    if (!trimmed || trimmed === "[object Object]") return "";
    return trimmed;
}

export function getStatValue(
    pokemon: unknown,
    statName: string,
    fallback: number
): number {
    if (!pokemon || typeof pokemon !== "object") return fallback;
    const rec = pokemon as Record<string, unknown>;
    const camelCaseName = statName.replace(/-([a-z])/g, (_, char: string) =>
        char.toUpperCase()
    );

    if (typeof rec[statName] === "number") return rec[statName] as number;
    if (typeof rec[camelCaseName] === "number") return rec[camelCaseName] as number;

    const stats = rec.stats;
    if (stats && typeof stats === "object" && !Array.isArray(stats)) {
        const statsMap = stats as Record<string, unknown>;
        if (typeof statsMap[statName] === "number") return statsMap[statName] as number;
        if (typeof statsMap[camelCaseName] === "number") {
            return statsMap[camelCaseName] as number;
        }
    }

    if (Array.isArray(stats)) {
        const found = stats.find((item) => {
            if (!item || typeof item !== "object") return false;
            const entry = item as {
                stat: { name?: string };
                name: string;
                base_stat: unknown;
                value: unknown;
            };
            return (
                entry.stat?.name === statName ||
                entry.name === statName ||
                entry.name === camelCaseName
            );
        }) as { base_stat?: unknown; value?: unknown } | undefined;

        if (typeof found?.base_stat === "number") return found.base_stat;
        if (typeof found?.value === "number") return found.value;
    }

    return fallback;
}

export function resolveCombatantSpriteUrl(
    pokemon: unknown,
    side: "player" | "enemy"
): string {
    if (!pokemon || typeof pokemon !== "object") return "";
    const rec = pokemon as {
        id: unknown;
        serialId: unknown;
        sprites: { back_default?: unknown; front_default?: unknown };
        spriteUrl: unknown;
    };

    const rawId = String(rec.id ?? rec.serialId ?? "").trim();
    const numericId = /^\d+$/.test(rawId) ? rawId : "";

    const classicBackUrl = numericId
        ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/back/${numericId}.png`
        : "";
    const classicFrontUrl = numericId
        ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${numericId}.png`
        : "";
    const officialArtworkUrl = numericId
        ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${numericId}.png`
        : "";

    const candidates: unknown[] =
        side === "player"
            ? [
                  classicBackUrl,
                  classicFrontUrl,
                  rec.sprites?.back_default,
                  rec.sprites?.front_default,
                  rec.spriteUrl,
              ]
            : [
                  classicFrontUrl,
                  rec.sprites?.front_default,
                  officialArtworkUrl,
                  rec.spriteUrl,
              ];

    return candidates.map(extractStringUrl).find((url) => url.length > 0) ?? "";
}