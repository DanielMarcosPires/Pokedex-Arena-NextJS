"use server";

import { ObjectPokemon } from "@/game/pokemon/objectPokemon";
import { getTypeTheme } from "@/styles/getTypeTheme";
import SyncPokemonTheme from "./SyncPokemonTheme";
import { randomInt } from "crypto";
import Typing from "./Typing";

interface ConcretePokemonStats {
    hp: number;
    attack: number;
    defense: number;
    specialAttack: number;
    specialDefense: number;
    speed: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readNonEmptyString(value: unknown, fallback: string): string {
    if (typeof value !== "string") {
        return fallback;
    }
    const clean = value.trim();
    return clean.length > 0 ? clean : fallback;
}

function readFiniteStat(
    record: Record<string, unknown>,
    key: string,
    fallback: number
): number {
    if (!Object.prototype.hasOwnProperty.call(record, key)) {
        return fallback;
    }
    const val = record[key];
    return typeof val === "number" && Number.isFinite(val) ? val : fallback;
}

function readConcreteStats(rawStats: unknown): ConcretePokemonStats {
    const fallbackStats: ConcretePokemonStats = {
        hp: 0,
        attack: 0,
        defense: 0,
        specialAttack: 0,
        specialDefense: 0,
        speed: 0,
    };

    if (!isRecord(rawStats)) {
        return fallbackStats;
    }

    return {
        hp: readFiniteStat(rawStats, "hp", 0),
        attack: readFiniteStat(rawStats, "attack", 0),
        defense: readFiniteStat(rawStats, "defense", 0),
        specialAttack: readFiniteStat(rawStats, "specialAttack", 0),
        specialDefense: readFiniteStat(rawStats, "specialDefense", 0),
        speed: readFiniteStat(rawStats, "speed", 0),
    };
}

function capitalizeWord(raw: string): string {
    const clean = raw.trim();
    if (clean.length === 0) {
        return "";
    }
    return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function readOfficialArtworkUrl(pokemonObj: unknown): string {
    if (!isRecord(pokemonObj) || typeof pokemonObj.getSprites !== "function") {
        return "";
    }
    try {
        const sprites: unknown = pokemonObj.getSprites();
        if (!isRecord(sprites) || !isRecord(sprites.other)) {
            return "";
        }
        const artwork = sprites.other["official-artwork"];
        if (!isRecord(artwork)) {
            return "";
        }
        return readNonEmptyString(artwork.front_default, "");
    } catch {
        return "";
    }
}

export async function Pokemon() {
    const pokemons = await ObjectPokemon();
    if (!Array.isArray(pokemons) || pokemons.length === 0) {
        return null;
    }

    const randomIndex = randomInt(pokemons.length);
    const pokemon = pokemons[randomIndex];
    if (!isRecord(pokemon)) {
        return null;
    }

    const rawTypes = Array.isArray(pokemon.types) ? pokemon.types : [];
    const types: string[] = [];
    for (let i = 0; i < rawTypes.length; i += 1) {
        const t = rawTypes[i];
        if (typeof t === "string" && t.trim().length > 0) {
            types.push(t.trim());
        }
    }

    const primaryType = types.length > 0 ? types[0] : "normal";
    const secondaryType = types.length > 1 ? types[1] : "";

    const rawName = readNonEmptyString(pokemon.name, "pokemon");
    const displayName = capitalizeWord(rawName);
    const description = readNonEmptyString(
        pokemon.description,
        `Detalhes de ${displayName} na Pokédex.`
    );
    const artworkUrl = readOfficialArtworkUrl(pokemon);

    const { cardClassName, surfaceStyle } = getTypeTheme({
        primaryType,
        secondaryType,
    });

    const abilities = Array.isArray(pokemon.abilities) ? pokemon.abilities : [];
    const stats = readConcreteStats(pokemon.stats);
    const moves = Array.isArray(pokemon.moves) ? pokemon.moves : [];

    const typeItems: React.ReactNode[] = [];
    for (let i = 0; i < types.length; i += 1) {
        const typeLabel = types[i];
        typeItems.push(
            <Typing key={`${typeLabel}-${i}`} text={typeLabel}>
                {typeLabel.toUpperCase()}
            </Typing>
        );
    }

    return (
        <div
            className={`flex h-full flex-col items-center justify-center p-6 text-center lg:flex-row ${cardClassName}`}
            style={surfaceStyle}
        >
            <SyncPokemonTheme
                types={types}
                pokemon={{
                    name: rawName,
                    description,
                    types,
                    abilities,
                    sprite: artworkUrl,
                    stats,
                    moves,
                }}
            />
            <div className="flex w-1/2 flex-col justify-center sm:flex-row">
                <img
                    width={300}
                    src={artworkUrl}
                    alt={rawName}
                />
                <footer className="flex w-full flex-col justify-center gap-4 text-center text-xl sm:text-start">
                    <div>
                        <h2 className="text-nowrap text-4xl">{displayName}</h2>
                    </div>
                    <ul className="flex flex-wrap justify-center gap-2">
                        {typeItems}
                    </ul>
                </footer>
            </div>
        </div>
    );
}