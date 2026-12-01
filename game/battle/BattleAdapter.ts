import type { BattleMove, MoveCategory, PokemonType } from "./BattleRules";
import type { PokemonMoveSummary } from "@/game/pokemon/Pokemon";
import { type KnownMoveConfig, KNOWN_MOVE_STATS } from "./Moves/Moves";
import type { BattleCombatant } from "../scenes/BattleScene";
import { getMoveInfo } from "@/data/pokeapi/data";
import { extractBattleMoveMetadata } from "./moveMetadata";

const pokeApiMoveCache = new Map<string, KnownMoveConfig>();

const FALLBACK_MOVES: BattleMove[] = [
    {
        id: "tackle-fallback",
        name: "Tackle",
        type: "normal",
        category: "physical",
        power: 40,
        accuracy: 100,
        description: "Investida física direta contra o oponente.",
    },
];

function extractStringUrl(value: unknown): string {
    if (typeof value === "string") {
        const trimmed = value.trim();
        if (trimmed && trimmed !== "[object Object]") {
            return trimmed;
        }
    }
    return "";
}

function formatMoveLabel(slug: string): string {
    return slug
        .split("-")
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ");
}

function mapDamageClass(damageClass?: string): MoveCategory {
    if (damageClass === "special") return "special";
    if (damageClass === "status") return "status";
    return "physical";
}

function normalizePokemonType(rawType?: string): PokemonType {
    const validTypes: PokemonType[] = [
        "normal",
        "fire",
        "water",
        "grass",
        "electric",
        "ice",
        "fighting",
        "poison",
        "ground",
        "flying",
        "psychic",
        "bug",
        "rock",
        "ghost",
        "dragon",
        "dark",
        "steel",
        "fairy",
        "stellar",
    ];
    const normalized = (rawType ?? "").toLowerCase() as PokemonType;
    return validTypes.includes(normalized) ? normalized : "normal";
}

function extractMoveDescription(data: any): string {
    const entries: Array<{ language?: { name?: string }; flavor_text?: string }> =
        data?.flavor_text_entries ?? [];

    const ptEntry = entries.find(
        (entry) => entry.language?.name === "pt" || entry.language?.name === "pt-BR"
    );
    const enEntry = entries.find((entry) => entry.language?.name === "en");

    const raw =
        ptEntry?.flavor_text ||
        enEntry?.flavor_text ||
        "Golpe obtido diretamente da PokéAPI.";

    return raw.replace(/[\n\f\r]+/g, " ").trim();
}

async function resolveMoveConfig(move: PokemonMoveSummary): Promise<KnownMoveConfig> {
    const slug = move.name.trim().toLowerCase().replace(/\s+/g, "-");
    const knownConfig = KNOWN_MOVE_STATS[slug];

    if (pokeApiMoveCache.has(slug)) {
        return pokeApiMoveCache.get(slug)!;
    }

    try {
        const data = await getMoveInfo(slug);
        const category = mapDamageClass(data?.damage_class?.name);
        const apiPower = typeof data?.power === "number" ? data.power : 0;
        const metadata = extractBattleMoveMetadata(data);

        const config: KnownMoveConfig = {
            type: normalizePokemonType(data?.type?.name),
            category,
            power: category === "status" ? 0 : apiPower,
            accuracy: typeof data?.accuracy === "number" ? data.accuracy : 100,
            description: knownConfig?.description ?? extractMoveDescription(data),
            priority: metadata.priority ?? knownConfig?.priority,
            protectsSelf: knownConfig?.protectsSelf,
            target: metadata.target,
            selfBoost: knownConfig?.selfBoost,
            selfBoosts:
                metadata.selfBoosts?.length ? metadata.selfBoosts : knownConfig?.selfBoosts,
            targetDebuff: knownConfig?.targetDebuff,
            targetDebuffs:
                metadata.targetDebuffs?.length
                    ? metadata.targetDebuffs
                    : knownConfig?.targetDebuffs,
            statusEffect: metadata.statusEffect ?? knownConfig?.statusEffect,
            healRatio: metadata.healRatio ?? knownConfig?.healRatio,
            drainRatio: metadata.drainRatio ?? knownConfig?.drainRatio,
            recoilRatio: metadata.recoilRatio ?? knownConfig?.recoilRatio,
            minHits: metadata.minHits,
            maxHits: metadata.maxHits,
            criticalStage: metadata.criticalStage,
        };

        pokeApiMoveCache.set(slug, config);
        return config;
    } catch (error) {
        if (knownConfig) {
            console.warn(
                `Não foi possível carregar os dados de ${move.name}; usando dados locais.`,
                error
            );
            pokeApiMoveCache.set(slug, knownConfig);
            return knownConfig;
        }
        throw new Error(
            `Não foi possível carregar os dados do golpe "${move.name}": ${
                error instanceof Error ? error.message : String(error)
            }`
        );
    }
}

async function adaptMoves(moves: PokemonMoveSummary[]): Promise<BattleMove[]> {
    if (!moves || moves.length === 0) {
        return FALLBACK_MOVES;
    }

    const selected = moves.slice(0, 4);

    return Promise.all(
        selected.map(async (move, index) => {
            const config = await resolveMoveConfig(move);
            return {
                id: `${move.name}-${index}`,
                name: formatMoveLabel(move.name),
                type: config.type,
                category: config.category,
                power: config.category === "status" ? 0 : config.power,
                accuracy: config.accuracy,
                description: config.description,
                priority: config.priority,
                target: config.target,
                protectsSelf: config.protectsSelf,
                selfBoost: config.selfBoost,
                selfBoosts: config.selfBoosts,
                targetDebuff: config.targetDebuff,
                targetDebuffs: config.targetDebuffs,
                statusEffect: config.statusEffect,
                healRatio: config.healRatio,
                drainRatio: config.drainRatio,
                recoilRatio: config.recoilRatio,
                minHits: config.minHits,
                maxHits: config.maxHits,
                criticalStage: config.criticalStage,
            } as BattleMove;
        })
    );
}

function getStatValue(pokemon: any, statName: string, fallback: number): number {
    const camelCaseName = statName.replace(/-([a-z])/g, (_, char) =>
        char.toUpperCase()
    );

    if (typeof pokemon?.[statName] === "number") {
        return pokemon[statName];
    }
    if (typeof pokemon?.[camelCaseName] === "number") {
        return pokemon[camelCaseName];
    }

    if (pokemon?.stats && !Array.isArray(pokemon.stats)) {
        if (typeof pokemon.stats[statName] === "number") {
            return pokemon.stats[statName];
        }
        if (typeof pokemon.stats[camelCaseName] === "number") {
            return pokemon.stats[camelCaseName];
        }
    }

    if (Array.isArray(pokemon?.stats)) {
        const found = pokemon.stats.find(
            (item: any) =>
                item?.stat?.name === statName ||
                item?.name === statName ||
                item?.name === camelCaseName
        );
        if (typeof found?.base_stat === "number") return found.base_stat;
        if (typeof found?.value === "number") return found.value;
    }

    return fallback;
}

export async function toBattleCombatant(
    pokemon: any,
    side: "player" | "enemy"
): Promise<BattleCombatant> {
    const moves = await adaptMoves(pokemon?.moves ?? []);

    const rawTypes: string[] = Array.isArray(pokemon?.types)
        ? pokemon.types
            .map((t: any) => (typeof t === "string" ? t : t?.type?.name ?? t?.name))
            .filter(Boolean)
        : ["normal"];

    const rawId = String(pokemon?.id ?? pokemon?.serialId ?? "").trim();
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

    const playerCandidates: unknown[] = [
        classicBackUrl,
        classicFrontUrl,
        pokemon?.sprites?.back_default,
        pokemon?.sprites?.front_default,
        pokemon?.spriteUrl,
    ];

    const enemyCandidates: unknown[] = [
        classicFrontUrl,
        pokemon?.sprites?.front_default,
        officialArtworkUrl,
        pokemon?.spriteUrl,
    ];

    const candidates = side === "player" ? playerCandidates : enemyCandidates;

    const finalSpriteUrl =
        candidates.map(extractStringUrl).find((url) => url.length > 0) ?? "";

    const maxHp = Math.max(20, getStatValue(pokemon, "hp", 60));
    const attack = Math.max(10, getStatValue(pokemon, "attack", 55));
    const defense = Math.max(10, getStatValue(pokemon, "defense", 50));
    const specialAttack = Math.max(10, getStatValue(pokemon, "special-attack", 55));
    const specialDefense = Math.max(10, getStatValue(pokemon, "special-defense", 50));
    const speed = Math.max(10, getStatValue(pokemon, "speed", 50));

    const formattedName = pokemon?.name
        ? String(pokemon.name).charAt(0).toUpperCase() + String(pokemon.name).slice(1)
        : side === "player"
            ? "Jogador"
            : "Inimigo";

    return {
        name: formattedName,
        species: String(pokemon?.species?.name ?? pokemon?.name ?? formattedName),
        level: typeof pokemon?.level === "number" ? pokemon.level : 50,
        ability: Array.isArray(pokemon?.abilities)
            ? String(pokemon.abilities[0]?.ability?.name ?? pokemon.abilities[0]?.name ?? "")
            : "",
        item: typeof pokemon?.item === "string" ? pokemon.item : "",
        nature: typeof pokemon?.nature === "string" ? pokemon.nature : "Serious",
        evs: pokemon?.evs,
        ivs: pokemon?.ivs,
        types: rawTypes.map((t) => t.toLowerCase()),
        spriteUrl: finalSpriteUrl,
        maxHp,
        currentHp: maxHp,
        attack,
        defense,
        specialAttack,
        specialDefense,
        speed,
        moves,
    };
}