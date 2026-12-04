import type { PokemonMoveOption } from "../PokemonActionModal";

export const MAX_SLOT_MOVES = 4;

export function resolveInitialMoveIds(
    baseMoves: readonly PokemonMoveOption[],
    currentMoves: readonly PokemonMoveOption[] | undefined
): string[] {
    if (currentMoves && currentMoves.length > 0) {
        return currentMoves
            .map((chosen) => {
                const matched = baseMoves.find(
                    (candidate) =>
                        candidate.name.toLowerCase() === chosen.name.toLowerCase()
                );
                return matched?.id ?? chosen.id;
            })
            .slice(0, MAX_SLOT_MOVES);
    }

    return baseMoves.slice(0, MAX_SLOT_MOVES).map((move) => move.id);
}

export function syncMoveIdsAfterEnrich(
    previousIds: readonly string[],
    enrichedMoves: readonly PokemonMoveOption[]
): string[] {
    const validIds = new Set(enrichedMoves.map((move) => move.id));
    const keptIds = previousIds.filter((id) => validIds.has(id));
    if (keptIds.length > 0) {
        return keptIds.slice(0, MAX_SLOT_MOVES);
    }
    return enrichedMoves.slice(0, MAX_SLOT_MOVES).map((move) => move.id);
}

export function toggleSlotMoveId(
    currentIds: readonly string[],
    moveId: string,
    maxMoves = MAX_SLOT_MOVES
): string[] {
    if (currentIds.includes(moveId)) {
        return currentIds.filter((id) => id !== moveId);
    }
    if (currentIds.length >= maxMoves) {
        return [...currentIds];
    }
    return [...currentIds, moveId];
}

export function pickRandomMoveIds(
    movesList: readonly PokemonMoveOption[],
    count = MAX_SLOT_MOVES
): string[] {
    if (movesList.length === 0) return [];
    const copy = [...movesList];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const temp = copy[i]!;
        copy[i] = copy[j]!;
        copy[j] = temp;
    }
    return copy.slice(0, count).map((move) => move.id);
}