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
type BattleStatus = NonNullable<BattlePartyMember["status"]>;

const VALID_STATUSES = new Set<BattleStatus>([
    "poison",
    "bad-poison",
    "sleep",
    "burn",
    "paralysis",
    "freeze",
]);

export interface HudPartyMemberLike {
    pokemon?: SelectablePokemon;
    name?: string;
    currentHp?: number;
    hp?: number;
    maxHp?: number;
    totalHp?: number;
    isFainted?: boolean;
    fainted?: boolean;
    isActive?: boolean;
    active?: boolean;
    status?: string | null;
}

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

function resolveCurrentHp(entry: HudPartyMemberLike): number | null {
    if (typeof entry.currentHp === "number") return entry.currentHp;
    if (typeof entry.hp === "number") return entry.hp;
    return null;
}

function resolveMaxHp(entry: HudPartyMemberLike): number {
    if (typeof entry.maxHp === "number" && entry.maxHp > 0) return entry.maxHp;
    if (typeof entry.totalHp === "number" && entry.totalHp > 0) return entry.totalHp;
    return 100;
}

function isMemberFainted(entry: HudPartyMemberLike): boolean {
    if (entry.isFainted || entry.fainted) return true;
    const hp = resolveCurrentHp(entry);
    return hp !== null && hp <= 0;
}

function isMemberActive(entry: HudPartyMemberLike): boolean {
    return !isMemberFainted(entry) && Boolean(entry.isActive ?? entry.active);
}

function parseBattleStatus(status: string | undefined): BattleStatus | undefined {
    if (!status) return undefined;
    return VALID_STATUSES.has(status as BattleStatus)
        ? (status as BattleStatus)
        : undefined;
}

export function applyChosenMovesToCombatant(
    combatant: ConvertedCombatant,
    chosenMoves: readonly PokemonMoveOption[] = []
): ConvertedCombatant {
    if (chosenMoves.length === 0) return combatant;

    const currentMoves: BattleMoveItem[] = Array.isArray(combatant.moves)
        ? combatant.moves
        : [];

    const mappedMoves: BattleMoveItem[] = chosenMoves.slice(0, 4).map((chosen) => {
        const chosenSlug = toMoveSlug(chosen.name || chosen.id);
        const knownConfig = KNOWN_MOVE_STATS[chosenSlug];

        const existingMatch = currentMoves.find((move) => {
            if (!move || typeof move !== "object") return false;
            const existingSlug = toMoveSlug(String(move.name ?? move.id ?? ""));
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
            existingMatch?.description ??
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
    party: readonly HudPartyMemberLike[] = [],
    fallbackTeam: readonly SelectablePokemon[] = []
): PartySlotState[] {
    const source: readonly HudPartyMemberLike[] =
        party.length > 0 ? party : fallbackTeam;

    return Array.from({ length: MAX_TEAM_SIZE }, (_, index) => {
        const entry = source[index];
        if (!entry) return "empty";
        if (isMemberFainted(entry)) return "fainted";
        return isMemberActive(entry) ? "active" : "available";
    });
}

export function buildPlayerSwitchMembers(
    party: readonly HudPartyMemberLike[] = [],
    fallbackTeam: readonly SelectablePokemon[] = []
): BattlePartyMember[] {
    const length = Math.max(party.length, fallbackTeam.length);

    return Array.from({ length }, (_, index) => {
        const hudEntry = party[index] ?? {};
        const fallbackPoke = fallbackTeam[index] ?? {
            name: `Pokémon ${index + 1}`,
        };
        const pokemon = hudEntry.pokemon ?? fallbackPoke;
        const maxHp = resolveMaxHp(hudEntry);
        const currentHp = resolveCurrentHp(hudEntry) ?? maxHp;
        const isFainted = isMemberFainted(hudEntry) || currentHp <= 0;

        return {
            index,
            pokemon,
            currentHp,
            maxHp,
            status: parseBattleStatus(hudEntry.status ?? ""),
            isActive: !isFainted && isMemberActive(hudEntry),
            isFainted,
        };
    });
}

export function areAllFainted(
    party: readonly HudPartyMemberLike[] = []
): boolean {
    if (party.length === 0) return false;
    return party.every((entry) => isMemberFainted(entry));
}