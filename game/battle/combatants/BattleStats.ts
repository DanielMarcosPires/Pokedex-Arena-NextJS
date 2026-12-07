import {
    getNextStatStage,
    MAX_STAT_STAGE,
    type BattleMove,
    type StatBoostTarget,
} from "../BattleRules";

export type BattleStatusCondition =
    | "none"
    | "poison"
    | "bad-poison"
    | "sleep"
    | "burn"
    | "paralysis"
    | "freeze";

export type ConcreteStatKey = "hp" | "atk" | "def" | "spa" | "spd" | "spe";

export type BattleStatValues = Record<ConcreteStatKey, number>;

export type ConcreteStatBoostMap = Record<StatBoostTarget, number>;

export interface BattleCombatant {
    uid?: string;
    hasSubstitute?: boolean;
    hp: number;
    id: string | number;
    name: string;
    species: string;
    level: number;
    ability: string;
    item: string;
    nature: string;
    evs: BattleStatValues;
    ivs: BattleStatValues;
    types: string[];
    spriteUrl: string;
    maxHp: number;
    currentHp: number;
    attack: number;
    defense: number;
    specialAttack: number;
    specialDefense: number;
    speed: number;
    moves: BattleMove[];
    status: BattleStatusCondition;
    sleepTurns: number;
    toxicTurns: number;
    baseStats: ConcreteStatBoostMap;
    statStages: ConcreteStatBoostMap;
}

export interface PartySlotSummary {
    index: number;
    name: string;
    spriteUrl: string;
    currentHp: number;
    maxHp: number;
    status: BattleStatusCondition;
    fainted: boolean;
    isActive: boolean;
}

export const MAX_PARTY_SIZE = 6;

export const EMPTY_BATTLE_STAT_VALUES: BattleStatValues = {
    hp: 0,
    atk: 0,
    def: 0,
    spa: 0,
    spd: 0,
    spe: 0,
};

export const STAT_LABELS: Record<StatBoostTarget, string> = {
    attack: "Attack",
    defense: "Defense",
    specialAttack: "Sp. Atk",
    specialDefense: "Sp. Def",
    speed: "Speed",
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readPositiveStat(
    record: Record<string, unknown>,
    key: StatBoostTarget,
    fallback: number
): number {
    const raw = record[key];
    if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
        return raw;
    }
    return fallback;
}

function readStageNumber(
    record: Record<string, unknown>,
    key: StatBoostTarget
): number {
    const raw = record[key];
    if (typeof raw === "number" && Number.isFinite(raw)) {
        return raw;
    }
    return 0;
}

export function createInitialStatStages(): ConcreteStatBoostMap {
    return {
        attack: 0,
        defense: 0,
        specialAttack: 0,
        specialDefense: 0,
        speed: 0,
    };
}

function normalizeBaseStats(combatant: BattleCombatant): ConcreteStatBoostMap {
    const rawBase = isRecord(combatant.baseStats) ? combatant.baseStats : {};
    return {
        attack: readPositiveStat(rawBase, "attack", combatant.attack),
        defense: readPositiveStat(rawBase, "defense", combatant.defense),
        specialAttack: readPositiveStat(
            rawBase,
            "specialAttack",
            combatant.specialAttack
        ),
        specialDefense: readPositiveStat(
            rawBase,
            "specialDefense",
            combatant.specialDefense
        ),
        speed: readPositiveStat(rawBase, "speed", combatant.speed),
    };
}

function normalizeStatStages(combatant: BattleCombatant): ConcreteStatBoostMap {
    const rawStages = isRecord(combatant.statStages) ? combatant.statStages : {};
    return {
        attack: readStageNumber(rawStages, "attack"),
        defense: readStageNumber(rawStages, "defense"),
        specialAttack: readStageNumber(rawStages, "specialAttack"),
        specialDefense: readStageNumber(rawStages, "specialDefense"),
        speed: readStageNumber(rawStages, "speed"),
    };
}

function normalizeStatValues(rawSpread: unknown): BattleStatValues {
    if (!isRecord(rawSpread)) {
        return { ...EMPTY_BATTLE_STAT_VALUES };
    }

    const spread: Record<string, unknown> = rawSpread;

    function readKey(key: ConcreteStatKey): number {
        const val = spread[key];
        return typeof val === "number" && Number.isFinite(val) ? val : 0;
    }

    return {
        hp: readKey("hp"),
        atk: readKey("atk"),
        def: readKey("def"),
        spa: readKey("spa"),
        spd: readKey("spd"),
        spe: readKey("spe"),
    };
}

export function cloneParty(party: BattleCombatant[]): BattleCombatant[] {
    const limit = Math.min(party.length, MAX_PARTY_SIZE);
    const cloned: BattleCombatant[] = [];

    for (let i = 0; i < limit; i += 1) {
        const p = party[i];
        const typesCopy: string[] = [];
        for (let t = 0; t < p.types.length; t += 1) {
            typesCopy.push(p.types[t]);
        }

        const movesCopy: BattleMove[] = [];
        for (let m = 0; m < p.moves.length; m += 1) {
            movesCopy.push(p.moves[m]);
        }

        const normalizedBaseStats = normalizeBaseStats(p);
        const normalizedStages = normalizeStatStages(p);

        cloned.push({
            ...p,
            types: typesCopy,
            moves: movesCopy,
            evs: normalizeStatValues(p.evs),
            ivs: normalizeStatValues(p.ivs),
            currentHp: p.maxHp,
            status: "none",
            sleepTurns: 0,
            toxicTurns: 0,
            baseStats: normalizedBaseStats,
            statStages: normalizedStages,
        });
    }

    return cloned;
}

export function applySelfBoost(
    combatant: BattleCombatant,
    stat: StatBoostTarget,
    stagesDelta: number
): string {
    const baseStats = normalizeBaseStats(combatant);
    const currentStages = normalizeStatStages(combatant);
    const currentStage = currentStages[stat];
    const nextStage = getNextStatStage(currentStage, stagesDelta);

    const nextStages: ConcreteStatBoostMap = {
        ...currentStages,
        [stat]: nextStage,
    };

    combatant.baseStats = baseStats;
    combatant.statStages = nextStages;

    const baseValue = baseStats[stat] > 0 ? baseStats[stat] : combatant[stat];
    combatant[stat] = Math.max(1, Math.round(baseValue * (1 + nextStage * 0.5)));

    const label = STAT_LABELS[stat];
    if (nextStage === currentStage && nextStage >= MAX_STAT_STAGE) {
        return `${label} de ${combatant.name} já está no estágio máximo (${MAX_STAT_STAGE}/${MAX_STAT_STAGE})!`;
    }

    return `${label} de ${combatant.name} subiu para o Estágio ${nextStage}/${MAX_STAT_STAGE}!`;
}