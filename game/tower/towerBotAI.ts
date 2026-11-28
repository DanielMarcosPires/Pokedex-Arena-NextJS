import type { BattleCombatant } from "../battle/BattleStats";
import type { BattleMove } from "../battle/BattleRules";

const TYPE_CHART: Record<string, Record<string, number>> = {
    normal: { rock: 0.5, ghost: 0, steel: 0.5 },
    fire: { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5, steel: 2 },
    water: { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
    electric: { water: 2, electric: 0.5, grass: 0.5, ground: 0, flying: 2, dragon: 0.5 },
    grass: { fire: 0.5, water: 2, grass: 0.5, poison: 0.5, ground: 2, flying: 0.5, bug: 0.5, rock: 2, dragon: 0.5, steel: 0.5 },
    ice: { fire: 0.5, water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2, steel: 0.5 },
    fighting: { normal: 2, ice: 2, poison: 0.5, flying: 0.5, psychic: 0.5, bug: 0.5, rock: 2, ghost: 0, dark: 2, steel: 2 },
    poison: { grass: 2, poison: 0.5, ground: 0.5, rock: 0.5, ghost: 0.5, steel: 0, fairy: 2 },
    ground: { fire: 2, electric: 2, grass: 0.5, poison: 2, flying: 0, bug: 0.5, rock: 2, steel: 2 },
    flying: { electric: 0.5, grass: 2, fighting: 2, bug: 2, rock: 0.5, steel: 0.5 },
    psychic: { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
    bug: { fire: 0.5, grass: 2, fighting: 0.5, poison: 0.5, flying: 0.5, psychic: 2, ghost: 0.5, dark: 2, steel: 0.5, fairy: 0.5 },
    rock: { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2, steel: 0.5 },
    ghost: { normal: 0, psychic: 2, ghost: 2, dark: 0.5 },
    dragon: { dragon: 2, steel: 0.5, fairy: 0 },
    dark: { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, fairy: 0.5 },
    steel: { fire: 0.5, water: 0.5, electric: 0.5, ice: 2, rock: 2, steel: 0.5, fairy: 2 },
    fairy: { fire: 0.5, fighting: 2, poison: 0.5, dragon: 2, dark: 2, steel: 0.5 },
};

export function getTypeEffectiveness(moveType: string, defenderTypes: string[]): number {
    const atk = moveType.toLowerCase();
    const chart = TYPE_CHART[atk] ?? {};
    let mult = 1;

    for (const defType of defenderTypes) {
        const factor = chart[defType.toLowerCase()];
        if (typeof factor === "number") {
            mult *= factor;
        }
    }

    return mult;
}

export function chooseBestBotMove(
    botActive: BattleCombatant,
    playerActive: BattleCombatant,
    aiTier: "basic" | "tactical" | "boss"
): number {
    const moves: BattleMove[] = botActive.moves ?? [];
    if (moves.length === 0) return 0;

    if (aiTier === "basic") {
        return Math.floor(Math.random() * moves.length);
    }

    let bestIndex = 0;
    let bestScore = -Infinity;

    moves.forEach((move, idx) => {
        const effectiveness = getTypeEffectiveness(move.type, playerActive.types ?? ["normal"]);
        const power = typeof move.power === "number" && move.power > 0 ? move.power : 35;
        const stab = (botActive.types ?? []).some(
            (t) => t.toLowerCase() === move.type.toLowerCase()
        )
            ? 1.25
            : 1;

        let score = power * effectiveness * stab;

        if (effectiveness === 0) {
            score = -999;
        } else if (aiTier === "boss" && move.category === "status") {
            const hpRatio = botActive.currentHp / Math.max(1, botActive.maxHp);
            score = hpRatio > 0.65 ? 55 : 10;
        }

        if (score > bestScore) {
            bestScore = score;
            bestIndex = idx;
        }
    });

    return bestIndex;
}

export function chooseBestBotSwitchIndex(
    botParty: BattleCombatant[],
    currentIndex: number,
    playerActive: BattleCombatant,
    aiTier: "basic" | "tactical" | "boss"
): number | null {
    if (aiTier === "basic") return null;

    const currentMon = botParty[currentIndex];
    if (!currentMon) return null;

    const currentThreat = Math.max(
        ...(playerActive.moves ?? []).map((m) =>
            getTypeEffectiveness(m.type, currentMon.types ?? ["normal"])
        ),
        1
    );

    const shouldSwitch =
        (aiTier === "boss" && currentThreat >= 2) || currentMon.currentHp <= 0;

    if (!shouldSwitch) return null;

    let bestCandidate: number | null = null;
    let bestScore = -Infinity;

    botParty.forEach((candidate, idx) => {
        if (idx === currentIndex || candidate.currentHp <= 0) return;

        const maxOutgoing = Math.max(
            ...(candidate.moves ?? []).map(
                (m) =>
                    (m.power ?? 35) * getTypeEffectiveness(m.type, playerActive.types ?? ["normal"])
            ),
            10
        );
        const incomingThreat = Math.max(
            ...(playerActive.moves ?? []).map((m) =>
                getTypeEffectiveness(m.type, candidate.types ?? ["normal"])
            ),
            1
        );

        const score = maxOutgoing - incomingThreat * 30;
        if (score > bestScore) {
            bestScore = score;
            bestCandidate = idx;
        }
    });

    return bestCandidate;
}