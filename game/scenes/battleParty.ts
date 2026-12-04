import type { BattleCombatant, PartySlotSummary } from "../battle/BattleStats";

export type FaintOutcome =
    | { kind: "enemy-switch"; nextIndex: number; message: string }
    | { kind: "player-switch"; message: string }
    | { kind: "finished"; winner: "player" | "enemy"; message: string };

export function hasAlivePokemon(party: BattleCombatant[]): boolean {
    return party.some((p) => p.currentHp > 0);
}

export function findNextAliveIndex(
    party: BattleCombatant[],
    startAfter = -1
): number {
    if (party.length === 0) return -1;
    const baseIndex =
        startAfter < -1 ? -1 : Math.min(startAfter, party.length - 1);

    for (let offset = 1; offset <= party.length; offset++) {
        const idx = (baseIndex + offset) % party.length;
        if (party[idx]!.currentHp > 0) return idx;
    }
    return -1;
}

export function toPartySummary(
    party: BattleCombatant[],
    activeIndex: number | number[]
): PartySlotSummary[] {
    const activeIndexes = new Set(
        Array.isArray(activeIndex) ? activeIndex : [activeIndex]
    );

    return party.map((p, index) => {
        const currentHp = Math.max(0, p.currentHp);
        const fainted = currentHp <= 0;
        return {
            index,
            name: p.name,
            spriteUrl: p.spriteUrl,
            currentHp,
            maxHp: p.maxHp,
            status: p.status,
            fainted,
            isActive: !fainted && activeIndexes.has(index),
        };
    });
}

export function resolveFaintOutcome(
    faintedSide: "player" | "enemy",
    playerParty: BattleCombatant[],
    enemyParty: BattleCombatant[],
    activePlayer: BattleCombatant,
    activeEnemy: BattleCombatant,
    activeEnemyIndex: number
): FaintOutcome {
    if (faintedSide === "enemy") {
        const nextIdx = findNextAliveIndex(enemyParty, activeEnemyIndex);
        if (nextIdx !== -1) {
            return {
                kind: "enemy-switch",
                nextIndex: nextIdx,
                message: `${activeEnemy.name} inimigo desmaiou! Próximo: ${enemyParty[nextIdx]!.name}!`,
            };
        }
        return {
            kind: "finished",
            winner: "player",
            message: "Todos os Pokémon inimigos desmaiaram! Vitória!",
        };
    }

    if (hasAlivePokemon(playerParty)) {
        return {
            kind: "player-switch",
            message: `${activePlayer.name} desmaiou! Escolha outro Pokémon da equipe.`,
        };
    }

    return {
        kind: "finished",
        winner: "enemy",
        message: "Todos os seus Pokémon desmaiaram! Derrota!",
    };
}