import type {
    BattlePartyMember,
    MemberStatusCondition,
} from "../../battle-hud/SwitchPokemonModal";
import type { PartySlotState } from "../../battle-hud/PartyPokeballs";
import type { SelectablePokemon } from "../../team-builder/PartySlotsPreview";
import type { PokemonStats } from "@/game/pokemon/Pokemon";

export const MAX_TEAM_SIZE = 6;

type MemberStatus = Exclude<MemberStatusCondition, null>;

const EMPTY_BATTLE_STATUS: MemberStatus = "none";

export interface HudPartyMemberLike {
    pokemon: SelectablePokemon;
    name: string;
    currentHp: number;
    hp: number;
    maxHp: number;
    totalHp: number;
    isFainted: boolean;
    fainted: boolean;
    isActive: boolean;
    active: boolean;
    status: string;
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

const EMPTY_HUD_MEMBER: HudPartyMemberLike = {
    pokemon: EMPTY_POKEMON,
    name: "",
    currentHp: 0,
    hp: 0,
    maxHp: 100,
    totalHp: 100,
    isFainted: false,
    fainted: false,
    isActive: false,
    active: false,
    status: "",
};

function resolveCurrentHp(entry: HudPartyMemberLike): number {
    if (entry.currentHp > 0) return entry.currentHp;
    if (entry.hp > 0) return entry.hp;
    return 0;
}

function resolveMaxHp(entry: HudPartyMemberLike): number {
    if (entry.maxHp > 0) return entry.maxHp;
    if (entry.totalHp > 0) return entry.totalHp;
    return 100;
}

function isMemberFainted(entry: HudPartyMemberLike): boolean {
    if (entry.isFainted || entry.fainted) return true;
    return resolveCurrentHp(entry) <= 0;
}

function isMemberActive(entry: HudPartyMemberLike): boolean {
    if (isMemberFainted(entry)) return false;
    return Boolean(entry.isActive || entry.active);
}

function parseBattleStatus(status: string): MemberStatus {
    const normalized = status.trim();
    if (normalized === "poison") return "poison";
    if (normalized === "bad-poison") return "bad-poison";
    if (normalized === "sleep") return "sleep";
    if (normalized === "burn") return "burn";
    if (normalized === "paralysis") return "paralysis";
    if (normalized === "freeze") return "freeze";
    return EMPTY_BATTLE_STATUS;
}

export function buildPartyPokeballSlots(
    party: readonly HudPartyMemberLike[],
    fallbackTeam: readonly SelectablePokemon[]
): PartySlotState[] {
    const useParty = party.length > 0;
    const activeCount = useParty ? party.length : fallbackTeam.length;
    const count = Math.max(MAX_TEAM_SIZE, activeCount);
    const slots: PartySlotState[] = [];

    for (let index = 0; index < count; index += 1) {
        if (useParty) {
            if (index >= party.length) {
                slots.push("empty");
                continue;
            }
            const entry = party[index];
            if (isMemberFainted(entry)) {
                slots.push("fainted");
                continue;
            }
            if (isMemberActive(entry)) {
                slots.push("active");
                continue;
            }
            slots.push("available");
            continue;
        }

        if (index >= fallbackTeam.length) {
            slots.push("empty");
            continue;
        }
        const fallbackEntry = fallbackTeam[index];
        if (fallbackEntry.name.trim().length === 0) {
            slots.push("empty");
            continue;
        }
        slots.push("available");
    }

    return slots;
}

export function buildPlayerSwitchMembers(
    party: readonly HudPartyMemberLike[],
    fallbackTeam: readonly SelectablePokemon[]
): BattlePartyMember[] {
    const length = Math.max(party.length, fallbackTeam.length);
    const members: BattlePartyMember[] = [];

    for (let index = 0; index < length; index += 1) {
        const hudEntry = index < party.length ? party[index] : EMPTY_HUD_MEMBER;
        const fallbackPoke =
            index < fallbackTeam.length
                ? fallbackTeam[index]
                : {
                      ...EMPTY_POKEMON,
                      name: `Pokémon ${index + 1}`,
                  };
        const hasHudPokemon = hudEntry.pokemon.name.trim().length > 0;
        const pokemon = hasHudPokemon ? hudEntry.pokemon : fallbackPoke;
        const maxHp = resolveMaxHp(hudEntry);
        const currentHp = resolveCurrentHp(hudEntry);
        const isFainted = isMemberFainted(hudEntry) || currentHp <= 0;

        members.push({
            index,
            pokemon,
            currentHp,
            maxHp,
            status: parseBattleStatus(hudEntry.status),
            isActive: !isFainted && isMemberActive(hudEntry),
            isFainted,
        });
    }

    return members;
}

export function areAllFainted(party: readonly HudPartyMemberLike[]): boolean {
    if (party.length === 0) return false;

    for (let i = 0; i < party.length; i += 1) {
        if (!isMemberFainted(party[i])) {
            return false;
        }
    }

    return true;
}