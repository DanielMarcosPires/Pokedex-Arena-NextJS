import type {
    BattleMove,
    BattleMoveStatChange,
    StatBoostTarget,
} from "./effectiveness/getTypeEffectiveness";

interface PokeApiNamedResource {
    name?: string;
}

interface PokeApiMoveStatChange {
    change?: number | null;
    stat?: PokeApiNamedResource | null;
}

interface PokeApiMoveMeta {
    ailment?: PokeApiNamedResource | null;
    ailment_chance?: number | null;
    crit_rate?: number | null;
    drain?: number | null;
    healing?: number | null;
    max_hits?: number | null;
    min_hits?: number | null;
    stat_chance?: number | null;
}

interface PokeApiMoveData {
    effect_chance?: number | null;
    meta?: PokeApiMoveMeta | null;
    priority?: number | null;
    stat_changes?: PokeApiMoveStatChange[] | null;
    target?: PokeApiNamedResource | null;
}

const STAT_NAMES: Record<string, StatBoostTarget> = {
    attack: "attack",
    defense: "defense",
    "special-attack": "specialAttack",
    "special-defense": "specialDefense",
    speed: "speed",
};

const STATUS_NAMES: Record<string, NonNullable<BattleMove["statusEffect"]>["status"]> = {
    burn: "burn",
    freeze: "freeze",
    paralysis: "paralysis",
    poison: "poison",
    "bad-poison": "bad-poison",
    sleep: "sleep",
};

function isPositiveNumber(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function readStatChanges(
    changes: PokeApiMoveStatChange[] | null | undefined,
    chance: number
): BattleMoveStatChange[] {
    if (!Array.isArray(changes)) return [];

    return changes.flatMap((entry) => {
        const statName = entry.stat?.name ?? "";
        const stat = STAT_NAMES[statName];
        const stages = entry.change;
        if (!stat || typeof stages !== "number" || stages === 0) return [];
        return [{ stat, stages, chance }];
    });
}

export function extractBattleMoveMetadata(data: unknown): Partial<BattleMove> {
    const move = data as PokeApiMoveData;
    const meta = move.meta ?? {};
    const target = move.target?.name;
    const effectChance = isPositiveNumber(move.effect_chance)
        ? move.effect_chance
        : isPositiveNumber(meta.stat_chance)
          ? meta.stat_chance
          : 100;
    const statusName = meta.ailment?.name ?? "";
    const status = STATUS_NAMES[statusName];
    const ailmentChance = isPositiveNumber(meta.ailment_chance)
        ? meta.ailment_chance
        : isPositiveNumber(move.effect_chance)
          ? move.effect_chance
          : 100;
    const statChanges = readStatChanges(move.stat_changes, effectChance);
    const changesTargetSelf = target === "user" || target === "user-and-allies";
    const drain = typeof meta.drain === "number" ? meta.drain : 0;
    const healing = typeof meta.healing === "number" ? meta.healing : 0;

    return {
        priority: typeof move.priority === "number" ? move.priority : undefined,
        target,
        statusEffect: status
            ? {
                  status,
                  chance: ailmentChance,
                  target: changesTargetSelf ? "self" : "enemy",
              }
            : undefined,
        selfBoosts: changesTargetSelf ? statChanges : undefined,
        targetDebuffs: changesTargetSelf ? undefined : statChanges,
        healRatio: healing > 0 ? healing / 100 : undefined,
        drainRatio: drain > 0 ? drain / 100 : undefined,
        recoilRatio: drain < 0 ? Math.abs(drain) / 100 : undefined,
        minHits: isPositiveNumber(meta.min_hits) ? meta.min_hits : undefined,
        maxHits: isPositiveNumber(meta.max_hits) ? meta.max_hits : undefined,
        criticalStage: typeof meta.crit_rate === "number" ? meta.crit_rate : undefined,
    };
}
