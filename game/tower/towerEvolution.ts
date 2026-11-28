import type { BattleCombatant } from "../battle/BattleStats";
import { buildCombatantFromPokeApi } from "./towerCombatantBuilder";

export interface EvolutionRule {
    fromSpeciesId: number;
    toSpeciesId: number;
    toName: string;
    minLevel: number;
}

export const KANTO_EVOLUTIONS: EvolutionRule[] = [
    { fromSpeciesId: 1, toSpeciesId: 2, toName: "Ivysaur", minLevel: 16 },
    { fromSpeciesId: 2, toSpeciesId: 3, toName: "Venusaur", minLevel: 32 },
    { fromSpeciesId: 4, toSpeciesId: 5, toName: "Charmeleon", minLevel: 16 },
    { fromSpeciesId: 5, toSpeciesId: 6, toName: "Charizard", minLevel: 36 },
    { fromSpeciesId: 7, toSpeciesId: 8, toName: "Wartortle", minLevel: 16 },
    { fromSpeciesId: 8, toSpeciesId: 9, toName: "Blastoise", minLevel: 36 },
    { fromSpeciesId: 10, toSpeciesId: 11, toName: "Metapod", minLevel: 7 },
    { fromSpeciesId: 11, toSpeciesId: 12, toName: "Butterfree", minLevel: 10 },
    { fromSpeciesId: 13, toSpeciesId: 14, toName: "Kakuna", minLevel: 7 },
    { fromSpeciesId: 14, toSpeciesId: 15, toName: "Beedrill", minLevel: 10 },
    { fromSpeciesId: 16, toSpeciesId: 17, toName: "Pidgeotto", minLevel: 18 },
    { fromSpeciesId: 19, toSpeciesId: 20, toName: "Raticate", minLevel: 20 },
    { fromSpeciesId: 74, toSpeciesId: 75, toName: "Graveler", minLevel: 25 },
];

export function extractSpeciesIdFromCombatantId(id: string | number | undefined): number | null {
    if (id === undefined || id === null) return null;
    const match = /^sp(\d+)-/.exec(String(id));
    if (!match) return null;
    const parsed = Number(match[1]);
    return Number.isFinite(parsed) ? parsed : null;
}

export function findEvolutionForCombatant(
    combatant: BattleCombatant,
    currentLevel: number
): EvolutionRule | null {
    const speciesId = extractSpeciesIdFromCombatantId(combatant.id);
    if (!speciesId) return null;

    return (
        KANTO_EVOLUTIONS.find(
            (rule) => rule.fromSpeciesId === speciesId && currentLevel >= rule.minLevel
        ) ?? null
    );
}

export async function evolveCombatant(
    combatant: BattleCombatant,
    rule: EvolutionRule,
    level: number
): Promise<BattleCombatant> {
    const evolved = await buildCombatantFromPokeApi(rule.toSpeciesId, rule.toName, level);
    const hpRatio =
        combatant.maxHp > 0 ? Math.max(0.1, combatant.currentHp / combatant.maxHp) : 1;
    const nextHp = Math.min(evolved.maxHp, Math.max(1, Math.round(evolved.maxHp * hpRatio)));

    return {
        ...evolved,
        currentHp: nextHp,
    };
}