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
        return [];
    }

    const forced = forceSwitch?.some(Boolean) ?? false;
    let reserves = (request.side?.pokemon ?? []).filter(p => !p.active && !p.condition.includes("fnt") && Number.parseFloat(p.condition) > 0).length;
    return Array.from({ length: count }, (_, index) => {
        if (forced) {
            if (!forceSwitch?.[index] || reserves <= 0) return "pass";
            reserves--;
            return "";
        }
        return request.active?.[index] ? "" : "pass";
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