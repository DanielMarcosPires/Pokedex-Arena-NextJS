import type { SimulatorRequest } from "@/game/battle/pokemonShowdownSimulator";

export function createInitialChoices(request: SimulatorRequest): string[] {
    const isWaiting = Boolean((request as { wait?: boolean }).wait);
    if (isWaiting || request.teamPreview) {
        return [];
    }

    const activeCount = request.active ? request.active.length : 0;
    const forceSwitch = request.forceSwitch;
    const count = Math.max(activeCount, forceSwitch ? forceSwitch.length : 0);

    if (count === 0) {
        return [""];
    }

    return Array.from({ length: count }, (_, index) => {
        if (forceSwitch && forceSwitch.length > 0) {
            return forceSwitch[index] ? "" : "pass";
        }
        return index < activeCount ? "" : "pass";
    });
}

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