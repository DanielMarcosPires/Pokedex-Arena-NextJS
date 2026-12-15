export interface ActiveSlot {
    slot: number;
    partyIndex: number;
    name: string;
}

// Preserve the original field positions. Showdown uses positive locations for
// foes and negative ones for allies, even when one position is empty.
export function resolveTargets(
    target: string,
    actorSlot: number,
    allies: readonly ActiveSlot[],
    foes: readonly ActiveSlot[]
) {
    const kind = target?.toLowerCase();
    const both = kind === "normal" || kind === "any";
    const enemies = both || kind === "adjacentfoe" ? foes : [];
    const partners = kind === "adjacentallyorself" ? allies :
        both || kind === "adjacentally" ? allies.filter(ally => ally.slot !== actorSlot) : [];
    return [
        ...enemies.map(({ slot, partyIndex, name }) => ({
            name, partyIndex, side: "enemy" as const, choice: slot + 1, label: name,
        })),
        ...partners.map(({ slot, partyIndex, name }) => ({
            name, partyIndex, side: "player" as const, choice: -(slot + 1),
            label: slot === actorSlot ? name + " (você)" : name,
        })),
    ];
}
