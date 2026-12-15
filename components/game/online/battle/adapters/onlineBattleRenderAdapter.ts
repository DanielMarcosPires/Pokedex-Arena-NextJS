import type {
    BattleCombatant,
    PartySlotSummary,
} from "@/game/battle/BattleStats";
import { MAX_PARTY_SIZE } from "@/game/battle/BattleStats";
import type { RenderedMoveEffect } from "@/game/battle/BattleRenderer";
import { remapMoveEffect as mirrorMoveEffect } from "./onlineBattleMirror";
export { swapSideTimers } from "./onlineBattleMirror";
import type { CanvasPokeballState } from "@/game/scenes/BattleScene";
import { EMPTY_COMBATANT } from "../BattleStageView";

export { getNickname, getTargets, getRequestedMemberIndex, isRequestMemberAvailable,
    normalizeMoveKey, type ChoiceTarget } from "../requests/showdownRequestTargets";
export { summaryFallbackAlive } from "./onlineBattlePartyView";

export function buildValidatedCombatant(params: {
    base: BattleCombatant;
    fallbackName: string;
    level: number;
    hp: number;
    maxHp: number;
    spriteUrl: string;
    attack: number;
    defense: number;
    specialAttack: number;
    specialDefense: number;
    speed: number;
}): BattleCombatant {
    const {
        base,
        fallbackName,
        level,
        hp,
        maxHp,
        spriteUrl,
        attack,
        defense,
        specialAttack,
        specialDefense,
        speed,
    } = params;

    const validName =
        base.name.trim().length > 0
            ? base.name.trim()
            : fallbackName.trim() || "Pokémon";
    const validLevel =
        typeof base.level === "number" && base.level > 0
            ? base.level
            : Math.max(1, level);
    const validMaxHp = maxHp > 0 ? maxHp : base.maxHp > 0 ? base.maxHp : 1;
    const validCurrentHp = Math.max(0, Math.min(hp, validMaxHp));
    const validHp =
        typeof base.hp === "number" && base.hp > 0 ? base.hp : validCurrentHp;

    return {
        ...base,
        name: validName,
        level: validLevel,
        hp: validHp,
        currentHp: validCurrentHp,
        maxHp: validMaxHp,
        spriteUrl: base.spriteUrl.trim().length > 0 ? base.spriteUrl : spriteUrl,
        attack: typeof base.attack === "number" ? base.attack : attack,
        defense: typeof base.defense === "number" ? base.defense : defense,
        specialAttack:
            typeof base.specialAttack === "number"
                ? base.specialAttack
                : specialAttack,
        specialDefense:
            typeof base.specialDefense === "number"
                ? base.specialDefense
                : specialDefense,
        speed: typeof base.speed === "number" ? base.speed : speed,
        types: base.types,
        moves: base.moves,
    };
}

export function getRenderedCombatant(
    party: BattleCombatant[],
    partySummary: PartySlotSummary[],
    partyIndex: number,
    fallbackName = "Pokémon"
): BattleCombatant {
    const combatant = party[partyIndex] ?? EMPTY_COMBATANT;
    const summary = partySummary.find((member) => member.index === partyIndex);
    const level = typeof combatant.level === "number" && combatant.level > 0 ? combatant.level : 50;

    if (!summary) {
        return buildValidatedCombatant({
            base: combatant,
            fallbackName,
            level,
            hp: combatant.currentHp,
            maxHp: combatant.maxHp,
            spriteUrl: "",
            attack: 0,
            defense: 0,
            specialAttack: 0,
            specialDefense: 0,
            speed: 0,
        });
    }

    return buildValidatedCombatant({
        base: combatant,
        fallbackName,
        level,
        hp: summary.currentHp,
        maxHp: summary.maxHp,
        spriteUrl: "",
        attack: 0,
        defense: 0,
        specialAttack: 0,
        specialDefense: 0,
        speed: 0,
    });
}

export function getPokeballSlots(
    party: PartySlotSummary[],
    activeIndexes: number[]
): CanvasPokeballState[] {
    return Array.from({ length: MAX_PARTY_SIZE }, (_, index) => {
        const member = party.find((entry) => entry.index === index);
        if (!member) return "empty";
        if (member.fainted) return "fainted";
        return activeIndexes.includes(index) ? "active" : "available";
    });
}

export function remapMoveEffect(effect: RenderedMoveEffect): RenderedMoveEffect {
    return mirrorMoveEffect(effect) ?? effect;
}

export function getHpBarColor(currentHp: number, maxHp: number): string {
    const safeMax = Math.max(1, maxHp);
    const ratio = Math.max(0, Math.min(1, currentHp / safeMax));
    if (ratio > 0.5) return "bg-emerald-500";
    if (ratio > 0.2) return "bg-amber-400";
    return "bg-rose-500";
}