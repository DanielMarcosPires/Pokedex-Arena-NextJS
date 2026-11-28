"use client";

import type { StatBoostTarget } from "@/app/_game/battle/BattleRules";
import { STAT_LABELS } from "@/app/_game/battle/BattleStats";

const STAT_KEYS: StatBoostTarget[] = [
    "attack",
    "defense",
    "specialAttack",
    "specialDefense",
    "speed",
];

export function StatStageBadges({
    statStages,
}: {
    statStages?: Partial<Record<StatBoostTarget, number>>;
}) {
    const active = STAT_KEYS
        .map((stat) => ({
            stat,
            label: STAT_LABELS[stat] ?? stat,
            stage: statStages?.[stat] ?? 0,
        }))
        .filter((item) => item.stage > 0);

    if (active.length === 0) return null;

    return (
        <div className="flex flex-wrap gap-1.5" aria-label="Estágios de atributos ativos">
            {active.map(({ stat, label, stage }) => (
                <span
                    key={stat}
                    className="rounded border border-sky-400/40 bg-sky-950/80 px-2 py-0.5 text-xs font-semibold text-sky-200"
                >
                    {label} · Estágio {stage}/5
                </span>
            ))}
        </div>
    );
}