import type {
    BattleMove,
    BattleMoveStatChange,
    StatBoostTarget,
} from "./effectiveness/getTypeEffectiveness";

type MoveStatusKind = NonNullable<BattleMove["statusEffect"]>["status"];

export interface ConcreteBattleMoveMetadata {
    priority: number;
    target: string;
    statusEffect: {
        status: MoveStatusKind;
        chance: number;
        target: "self" | "enemy";
    };
    selfBoosts: BattleMoveStatChange[];
    targetDebuffs: BattleMoveStatChange[];
    healRatio: number;
    drainRatio: number;
    recoilRatio: number;
    minHits: number;
    maxHits: number;
    criticalStage: number;
}

const STAT_NAMES: Record<string, StatBoostTarget> = {
    attack: "attack",
    defense: "defense",
    "special-attack": "specialAttack",
    "special-defense": "specialDefense",
    speed: "speed",
};

const STATUS_NAMES: Record<string, MoveStatusKind> = {
    burn: "burn",
    freeze: "freeze",
    paralysis: "paralysis",
    poison: "poison",
    "bad-poison": "bad-poison",
    sleep: "sleep",
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOwn(record: Record<string, unknown>, key: string): boolean {
    return Object.prototype.hasOwnProperty.call(record, key);
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value);
}

function readFiniteNumber(value: unknown, fallback: number): number {
    return isFiniteNumber(value) ? value : fallback;
}

function readPositiveNumber(value: unknown, fallback: number): number {
    return isFiniteNumber(value) && value > 0 ? value : fallback;
}

function readNonEmptyString(value: unknown, fallback: string): string {
    if (typeof value !== "string") {
        return fallback;
    }
    const clean = value.trim();
    return clean.length > 0 ? clean : fallback;
}

function readNamedResourceName(value: unknown, fallback: string): string {
    if (!isRecord(value)) {
        return fallback;
    }
    return readNonEmptyString(value.name, fallback);
}

function resolveStatBoostTarget(statName: string): {
    found: boolean;
    target: StatBoostTarget;
} {
    const clean = statName.trim().toLowerCase();
    const record = STAT_NAMES as unknown as Record<string, unknown>;
    if (clean.length > 0 && hasOwn(record, clean)) {
        const mapped = record[clean];
        if (typeof mapped === "string" && mapped.length > 0) {
            return {
                found: true,
                target: mapped as StatBoostTarget,
            };
        }
    }
    return {
        found: false,
        target: "attack",
    };
}

function resolveStatusKind(statusName: string): {
    found: boolean;
    status: MoveStatusKind;
} {
    const clean = statusName.trim().toLowerCase();
    const record = STATUS_NAMES as unknown as Record<string, unknown>;
    if (clean.length > 0 && hasOwn(record, clean)) {
        const mapped = record[clean];
        if (typeof mapped === "string" && mapped.length > 0) {
            return {
                found: true,
                status: mapped as MoveStatusKind,
            };
        }
    }
    return {
        found: false,
        status: "poison",
    };
}

function readStatChanges(
    changes: unknown,
    chance: number
): BattleMoveStatChange[] {
    const result: BattleMoveStatChange[] = [];
    if (!Array.isArray(changes)) {
        return result;
    }

    for (let i = 0; i < changes.length; i += 1) {
        const entry = changes[i];
        if (!isRecord(entry)) {
            continue;
        }

        const statName = readNamedResourceName(entry.stat, "");
        const resolvedStat = resolveStatBoostTarget(statName);
        const stages = readFiniteNumber(entry.change, 0);

        if (!resolvedStat.found || stages === 0) {
            continue;
        }

        result.push({
            stat: resolvedStat.target,
            stages,
            chance,
        });
    }

    return result;
}

function cloneStatChanges(
    items: readonly BattleMoveStatChange[]
): BattleMoveStatChange[] {
    const copy: BattleMoveStatChange[] = [];
    for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        copy.push({
            stat: item.stat,
            stages: item.stages,
            chance: item.chance,
        });
    }
    return copy;
}

export function createEmptyBattleMoveMetadata(): ConcreteBattleMoveMetadata {
    return {
        priority: 0,
        target: "selected-pokemon",
        statusEffect: {
            status: "poison",
            chance: 0,
            target: "enemy",
        },
        selfBoosts: [],
        targetDebuffs: [],
        healRatio: 0,
        drainRatio: 0,
        recoilRatio: 0,
        minHits: 1,
        maxHits: 1,
        criticalStage: 0,
    };
}

export function extractBattleMoveMetadata(
    data: unknown
): ConcreteBattleMoveMetadata {
    const fallback = createEmptyBattleMoveMetadata();
    if (!isRecord(data)) {
        return fallback;
    }

    const meta: Record<string, unknown> = isRecord(data.meta) ? data.meta : {};
    const target = readNamedResourceName(data.target, "selected-pokemon");

    const moveEffectChance = readFiniteNumber(data.effect_chance, 0);
    const metaStatChance = readFiniteNumber(meta.stat_chance, 0);
    const effectChance =
        moveEffectChance > 0
            ? moveEffectChance
            : metaStatChance > 0
              ? metaStatChance
              : 100;

    const statusName = readNamedResourceName(meta.ailment, "");
    const resolvedStatus = resolveStatusKind(statusName);

    const metaAilmentChance = readFiniteNumber(meta.ailment_chance, 0);
    const ailmentChance =
        metaAilmentChance > 0
            ? metaAilmentChance
            : moveEffectChance > 0
              ? moveEffectChance
              : 100;

    const statChanges = readStatChanges(data.stat_changes, effectChance);
    const positiveChanges: BattleMoveStatChange[] = [];
    const negativeChanges: BattleMoveStatChange[] = [];

    for (let i = 0; i < statChanges.length; i += 1) {
        const item = statChanges[i];
        if (item.stages > 0) {
            positiveChanges.push({
                stat: item.stat,
                stages: item.stages,
                chance: item.chance,
            });
        } else if (item.stages < 0) {
            negativeChanges.push({
                stat: item.stat,
                stages: item.stages,
                chance: item.chance,
            });
        }
    }

    const changesTargetSelf =
        target === "user" || target === "user-and-allies";

    const selfBoosts = changesTargetSelf
        ? cloneStatChanges(positiveChanges)
        : [];
    const targetDebuffs = !changesTargetSelf
        ? cloneStatChanges(negativeChanges)
        : [];

    const drain = readFiniteNumber(meta.drain, 0);
    const healing = readFiniteNumber(meta.healing, 0);
    const minHits = readPositiveNumber(meta.min_hits, 1);
    const maxHits = Math.max(minHits, readPositiveNumber(meta.max_hits, minHits));

    return {
        priority: readFiniteNumber(data.priority, 0),
        target,
        statusEffect: resolvedStatus.found
            ? {
                  status: resolvedStatus.status,
                  chance: ailmentChance,
                  target: changesTargetSelf ? "self" : "enemy",
              }
            : {
                  status: "poison",
                  chance: 0,
                  target: changesTargetSelf ? "self" : "enemy",
              },
        selfBoosts,
        targetDebuffs,
        healRatio: healing > 0 ? healing / 100 : 0,
        drainRatio: drain > 0 ? drain / 100 : 0,
        recoilRatio: drain < 0 ? Math.abs(drain) / 100 : 0,
        minHits,
        maxHits,
        criticalStage: readFiniteNumber(meta.crit_rate, 0),
    };
}