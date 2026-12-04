import type { BattleCombatant, PartySlotSummary } from "@/game/battle/BattleStats";

export interface ParsedHp {
    hp: number;
    maxHp: number;
}

export function parseHp(condition?: string): ParsedHp | null {
    if (!condition) return null;
    const text = condition.trim();
    if (!text || text.startsWith("0 ")) return { hp: 0, maxHp: 0 };

    const token = text.split(/\s+/)[0] ?? "";
    const parts = token.split("/");
    const cur = Number(parts[0]);
    const max = Number(parts[1]);

    if (!Number.isFinite(cur) || !Number.isFinite(max) || max <= 0) {
        return null;
    }

    return {
        hp: Math.max(0, cur),
        maxHp: max,
    };
}

function readPositiveNumber(value: unknown): number | null {
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
        return null;
    }
    return value;
}

function readNonNegativeNumber(value: unknown): number | null {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
        return null;
    }
    return value;
}

export function mapParty(params: {
    base: BattleCombatant[];
    summary: PartySlotSummary[];
    activeIdx: number;
    hpFallback: unknown;
    maxHpFallback: unknown;
    condByIdx: ReadonlyMap<number, string>;
}): BattleCombatant[] {
    const { base, summary, activeIdx, hpFallback, maxHpFallback, condByIdx } = params;

    return base.map((member, index) => {
        const slot = summary.find((entry) => entry.index === index) ?? summary[index];
        const slotObj = slot as unknown as Record<string, unknown> | undefined;
        const parsed = parseHp(condByIdx.get(index));

        const activeMax =
            index === activeIdx ? readPositiveNumber(maxHpFallback) : null;
        const maxHp =
            (parsed && parsed.maxHp > 0 ? parsed.maxHp : null) ??
            readPositiveNumber(slotObj?.maxHp) ??
            activeMax ??
            readPositiveNumber(member.maxHp) ??
            100;

        const activeHp =
            index === activeIdx ? readNonNegativeNumber(hpFallback) : null;
        const baseHp = readNonNegativeNumber(member.currentHp ?? member.hp) ?? maxHp;
        const rawHp =
            parsed?.hp ??
            readNonNegativeNumber(slotObj?.hp) ??
            activeHp ??
            baseHp;

        const hp = Math.min(maxHp, Math.max(0, rawHp));

        return {
            ...member,
            name: member.name || "Pokémon",
            hp,
            maxHp,
            currentHp: hp,
        };
    });
}