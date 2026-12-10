export { createInitialChoices } from "../../../../../game/battle/turn/requestChoices.ts";

export function hasCompleteChoices(choices: readonly string[]): boolean {
    if (choices.length === 0) return false;
    return choices.every((choice) => choice.trim().length > 0);
}

export function formatChoicesPayload(choices: readonly string[]): string {
    return choices
        .map((choice) => choice.trim())
        .filter((choice) => choice.length > 0)
        .join(", ");
}

export function getUsedSwitchIndexes(choices: readonly string[]): number[] {
    const used: number[] = [];
    for (const choice of choices) {
        if (!choice.startsWith("switch ")) continue;
        const parsedIndex = Number.parseInt(choice.slice("switch ".length), 10) - 1;
        if (Number.isFinite(parsedIndex) && parsedIndex >= 0) {
            used.push(parsedIndex);
        }
    }
    return used;
}