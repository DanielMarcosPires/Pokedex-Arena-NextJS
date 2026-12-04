import type { HudState } from "../battle-hud/types";
import type { SelectablePokemon } from "../team-builder/PartySlotsPreview";
import type { PokemonStats } from "@/game/pokemon/Pokemon";
import { areAllFainted, type HudPartyMemberLike } from "./gameCanvasHelpers";

export interface TowerOutcome {
    finished: boolean;
    playerWon: boolean;
}

const EMPTY_STATS: PokemonStats = {
    hp: 0,
    attack: 0,
    defense: 0,
    specialAttack: 0,
    specialDefense: 0,
    speed: 0,
};

const EMPTY_POKEMON: SelectablePokemon = {
    id: 0,
    name: "",
    getSprites: () => ({ front_default: "" }),
    sprites: { front_default: "" },
    species: "",
    types: [],
    spriteUrl: "",
    stats: EMPTY_STATS,
    moves: []
};

function toMemberLikeList(slots: HudState["playerParty"]): HudPartyMemberLike[] {
    const members: HudPartyMemberLike[] = [];

    for (let index = 0; index < slots.length; index += 1) {
        const slot = slots[index];
        const currentHp = slot.currentHp > 0 ? slot.currentHp : 0;
        const maxHp = slot.maxHp > 0 ? slot.maxHp : 100;
        const isFainted = Boolean(slot.fainted) || currentHp <= 0;
        const isActive = !isFainted && Boolean(slot.isActive);

        members.push({
            pokemon: EMPTY_POKEMON,
            name: slot.name || `Pokémon ${index + 1}`,
            currentHp,
            hp: currentHp,
            maxHp,
            totalHp: maxHp,
            isFainted,
            fainted: isFainted,
            isActive,
            active: isActive,
            status: slot.status || "",
        });
    }

    return members;
}

function hasDefeatSignal(
    phase: string,
    winner: string,
    playerAllFainted: boolean
): boolean {
    if (playerAllFainted) return true;
    if (
        phase.includes("defeat") ||
        phase.includes("lose") ||
        phase.includes("lost")
    ) {
        return true;
    }
    if (
        winner.includes("enemy") ||
        winner.includes("bot") ||
        winner.includes("defeat") ||
        winner.includes("lose")
    ) {
        return true;
    }
    return false;
}

function hasVictorySignal(
    phase: string,
    winner: string,
    enemyAllFainted: boolean
): boolean {
    if (enemyAllFainted) return true;
    if (phase.includes("victory") || phase.includes("win")) return true;
    if (
        winner.includes("player") ||
        winner.includes("win") ||
        winner.includes("victory")
    ) {
        return true;
    }
    return false;
}

export function evaluateTowerOutcome(hud: HudState): TowerOutcome {
    const phase = String(hud.phase).toLowerCase();
    const winner = String(hud.winnerSide).toLowerCase();

    const playerMembers = toMemberLikeList(hud.playerParty);
    const enemyMembers = toMemberLikeList(hud.enemyParty);

    const defeated = hasDefeatSignal(phase, winner, areAllFainted(playerMembers));
    if (defeated) {
        return { finished: true, playerWon: false };
    }

    const won = hasVictorySignal(phase, winner, areAllFainted(enemyMembers));
    if (won) {
        return { finished: true, playerWon: true };
    }

    const endedByPhase =
        phase === "finished" ||
        phase.includes("gameover") ||
        phase.includes("ended");

    return {
        finished: endedByPhase,
        playerWon: hud.winnerSide === "player",
    };
}