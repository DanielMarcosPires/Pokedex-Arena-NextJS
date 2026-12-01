import { toBattleCombatant } from "@/game/battle/BattleAdapter";
import type { BattleCombatant } from "@/game/battle/BattleStats";
import { KNOWN_MOVE_STATS } from "@/game/battle/Moves/Moves";
import type { BattlePartyMember } from "../battle-hud/SwitchPokemonModal";
import type { PartySlotState } from "../battle-hud/PartyPokeballs";
import type { SelectablePokemon } from "../team-builder/PartySlotsPreview";
import type { PokemonMoveOption } from "../team-builder/PokemonActionModal";

export const MAX_TEAM_SIZE = 6;

export type ConvertedCombatant = Awaited<ReturnType<typeof toBattleCombatant>>;
type BattleMoveItem = ConvertedCombatant["moves"][number];

export interface TowerBattleOverride {
    title: string;
    playerId: "p1" | "p2";
    playerParty: BattleCombatant[];
    enemyParty: BattleCombatant[];
    onVictory: (
        updatedPlayerParty?: BattleCombatant[],
        didWin?: boolean
    ) => void;
}

function toMoveSlug(value: string): string {
    return value
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
}

export function applyChosenMovesToCombatant(
    combatant: ConvertedCombatant,
    chosenMoves: PokemonMoveOption[] | undefined
): ConvertedCombatant {
    if (!chosenMoves?.length) return combatant;

    const currentMoves: BattleMoveItem[] = Array.isArray(combatant.moves)
        ? combatant.moves
        : [];

    const mappedMoves: BattleMoveItem[] = chosenMoves.slice(0, 4).map((chosen) => {
        const chosenSlug = toMoveSlug(chosen.name || chosen.id);
        const knownConfig = KNOWN_MOVE_STATS[chosenSlug];

        const existingMatch = currentMoves.find((move) => {
            if (!move || typeof move !== "object") return false;
            const moveObj = move as unknown as Record<string, unknown>;
            const existingSlug = toMoveSlug(
                String(moveObj.name ?? moveObj.id ?? "")
            );
            return existingSlug === chosenSlug;
        });

        if (existingMatch && !knownConfig) return existingMatch;

        const category =
            (chosen.category as BattleMoveItem["category"] | undefined) ??
            knownConfig?.category ??
            "physical";
        const power =
            category === "status"
                ? 0
                : (typeof chosen.power === "number" ? chosen.power : undefined) ??
                  knownConfig?.power ??
                  40;
        const accuracy =
            (typeof chosen.accuracy === "number" ? chosen.accuracy : undefined) ??
            knownConfig?.accuracy ??
            100;
        const type =
            (chosen.type as BattleMoveItem["type"] | undefined) ??
            knownConfig?.type ??
            "normal";
        const description =
            knownConfig?.description ??
            chosen.description ??
            (existingMatch as unknown as { description?: string } | undefined)
                ?.description ??
            "Golpe sem descrição disponível.";

        return {
            id: chosen.id || chosenSlug,
            name: chosen.name,
            type,
            category,
            power,
            accuracy,
            priority: chosen.priority ?? knownConfig?.priority ?? 0,
            protectsSelf: knownConfig?.protectsSelf,
            target: chosen.target,
            selfBoost: chosen.selfBoost ?? knownConfig?.selfBoost,
            selfBoosts: chosen.selfBoosts ?? knownConfig?.selfBoosts,
            targetDebuff: chosen.targetDebuff ?? knownConfig?.targetDebuff,
            targetDebuffs: chosen.targetDebuffs ?? knownConfig?.targetDebuffs,
            statusEffect: chosen.statusEffect ?? knownConfig?.statusEffect,
            healRatio: chosen.healRatio ?? knownConfig?.healRatio,
            drainRatio: chosen.drainRatio ?? knownConfig?.drainRatio,
            recoilRatio: chosen.recoilRatio ?? knownConfig?.recoilRatio,
            minHits: chosen.minHits ?? knownConfig?.minHits,
            maxHits: chosen.maxHits ?? knownConfig?.maxHits,
            criticalStage: chosen.criticalStage ?? knownConfig?.criticalStage,
            description,
        } as BattleMoveItem;
    });

    return { ...combatant, moves: mappedMoves };
}

export function buildPartyPokeballSlots(
    party: unknown[] | undefined,
    fallbackTeam: SelectablePokemon[]
): PartySlotState[] {
    const source = Array.isArray(party) && party.length > 0 ? party : fallbackTeam;

    return Array.from({ length: MAX_TEAM_SIZE }, (_, index) => {
        const item = source[index];
        if (!item || typeof item !== "object") return "empty";

        const entry = item as Record<string, unknown>;
        const currentHp =
            typeof entry.currentHp === "number"
                ? entry.currentHp
                : typeof entry.hp === "number"
                  ? entry.hp
                  : undefined;
        const isFainted =
            Boolean(entry.isFainted) ||
            Boolean(entry.fainted) ||
            (typeof currentHp === "number" && currentHp <= 0);

        if (isFainted) return "fainted";

        const isActive = Boolean(entry.isActive) || Boolean(entry.active);
        return isActive ? "active" : "available";
    });
}

export function buildPlayerSwitchMembers(
    party: unknown[] | undefined,
    fallbackTeam: SelectablePokemon[]
): BattlePartyMember[] {
    const length = Math.max(
        Array.isArray(party) ? party.length : 0,
        fallbackTeam.length
    );

    return Array.from({ length }, (_, index) => {
        const hudEntry =
            Array.isArray(party) && party[index] && typeof party[index] === "object"
                ? (party[index] as Record<string, unknown>)
                : {};
        const fallbackPoke = fallbackTeam[index] ?? { name: `Pokémon ${index + 1}` };
        const pokemon =
            (hudEntry.pokemon as SelectablePokemon | undefined) ?? fallbackPoke;
        const maxHp =
            typeof hudEntry.maxHp === "number"
                ? hudEntry.maxHp
                : typeof hudEntry.totalHp === "number"
                  ? hudEntry.totalHp
                  : 100;
        const currentHp =
            typeof hudEntry.currentHp === "number"
                ? hudEntry.currentHp
                : typeof hudEntry.hp === "number"
                  ? hudEntry.hp
                  : maxHp;
        const isFainted =
            Boolean(hudEntry.isFainted) ||
            Boolean(hudEntry.fainted) ||
            currentHp <= 0;
        const isActive =
            !isFainted && (Boolean(hudEntry.isActive) || Boolean(hudEntry.active));
        const status =
            hudEntry.status === "poison" ||
            hudEntry.status === "bad-poison" ||
            hudEntry.status === "sleep" ||
            hudEntry.status === "burn" ||
            hudEntry.status === "paralysis" ||
            hudEntry.status === "freeze"
                ? hudEntry.status
                : undefined;

        return {
            index,
            pokemon,
            currentHp,
            maxHp,
            status,
            isActive,
            isFainted,
        };
    });
}

export function areAllFainted(party: unknown[] | undefined): boolean {
    if (!Array.isArray(party) || party.length === 0) return false;
    const populatedMembers = party.filter(
        (member): member is Record<string, unknown> =>
            Boolean(member) && typeof member === "object"
    );
    if (populatedMembers.length === 0) return false;

    return populatedMembers.every((entry) => {
        const hp =
            typeof entry.currentHp === "number"
                ? entry.currentHp
                : typeof entry.hp === "number"
                  ? entry.hp
                  : undefined;
        return (
            Boolean(entry.isFainted) ||
            Boolean(entry.fainted) ||
            (typeof hp === "number" && hp <= 0)
        );
    });
}