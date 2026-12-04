"use client";

export interface PokemonStatBarItem {
    label: string;
    value: number;
}

interface PokemonStatsChartProps {
    types: string[];
    stats: PokemonStatBarItem[];
    maxStatScale: number;
}

const DEFAULT_MAX_STAT_SCALE = 180;

function normalizeStatLabel(rawLabel: string): string {
    const key = rawLabel.trim().toLowerCase().replace(/[\s_-]+/g, "");
    switch (key) {
        case "hp":
            return "HP";
        case "attack":
        case "atk":
            return "Ataque";
        case "defense":
        case "def":
            return "Defesa";
        case "specialattack":
        case "spatk":
        case "spa":
            return "Sp. Atk";
        case "specialdefense":
        case "spdef":
        case "spd":
            return "Sp. Def";
        case "speed":
        case "spe":
            return "Velocidade";
        default:
            return rawLabel;
    }
}

function getBarColorClass(value: number): string {
    if (value >= 110) return "bg-emerald-400";
    if (value >= 80) return "bg-sky-400";
    if (value >= 55) return "bg-amber-400";
    return "bg-rose-400";
}

function resolveStatScale(maxStatScale: number): number {
    if (Number.isFinite(maxStatScale) && maxStatScale > 0) {
        return maxStatScale;
    }
    return DEFAULT_MAX_STAT_SCALE;
}

export function PokemonStatsChart({
    types,
    stats,
    maxStatScale = DEFAULT_MAX_STAT_SCALE,
}: PokemonStatsChartProps) {
    const scale = resolveStatScale(maxStatScale);
    const rows = [];

    for (let index = 0; index < stats.length; index += 1) {
        const stat = stats[index];
        const safeValue = Math.max(0, stat.value);
        const percent = Math.min(100, Math.round((safeValue / scale) * 100));

        rows.push(
            <div
                key={`${stat.label}-${index}`}
                className="grid grid-cols-[76px_38px_minmax(0,1fr)] items-center gap-2.5 text-sm"
            >
                <span className="truncate font-medium text-slate-300">
                    {normalizeStatLabel(stat.label)}
                </span>

                <span className="text-right font-mono font-bold text-white">
                    {safeValue}
                </span>

                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                        className={`h-full rounded-full transition-all duration-300 ${getBarColorClass(safeValue)}`}
                        style={{ width: `${percent}%` }}
                    />
                </div>
            </div>
        );
    }

    return (
        <div
            data-types-count={types.length}
            className="space-y-3 rounded-lg border border-slate-800 bg-slate-950/75 p-3.5"
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold uppercase tracking-wider text-sky-300">
                    Sumário do Pokémon
                </h4>
            </div>

            {rows.length === 0 ? (
                <p className="text-sm text-slate-400">
                    Stats base não disponíveis para este Pokémon.
                </p>
            ) : (
                <div className="space-y-2.5">{rows}</div>
            )}
        </div>
    );
}