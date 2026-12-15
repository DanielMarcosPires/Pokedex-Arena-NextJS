import type { SimulatorRequest } from "../simulator/pokemonShowdownSimulator";

export type RequestKind = "wait" | "teamPreview" | "move" | "switch";

export function getRequestKind(request: SimulatorRequest): RequestKind {
    if (request.wait) return "wait";
    if (request.teamPreview) return "teamPreview";
    if (request.forceSwitch?.some(Boolean)) return "switch";
    if (request.active?.length) return "move";
    return "wait";
}

export function createInitialChoices(request: SimulatorRequest): string[] {
    const kind = getRequestKind(request);
    if (kind === "wait" || kind === "teamPreview") {
        return [];
    }

    const { forceSwitch } = request;
    const count = Math.max(request.active?.length ?? 0, forceSwitch?.length ?? 0);
    const forced = kind === "switch";
    const party = request.side?.pokemon ?? [];
    let reserves = party.filter(p => !p.active && isRequestMemberAvailable(p.condition)).length;
    const activeMembers = party.filter(p => p.active);
    return Array.from({ length: count }, (_, index) => {
        if (forced) {
            if (!forceSwitch?.[index] || reserves <= 0) return "pass";
            reserves--;
            return "";
        }
        const member = activeMembers[index];
        const fainted = member && !isRequestMemberAvailable(member.condition);
        return request.active?.[index] && !fainted ? "" : "pass";
    });
}

// Showdown sends only the move name and id for a locked continuation.
export function isLockedMoveRequest(moves: readonly { target?: string; pp?: number }[]): boolean {
    return moves.length === 1 && !moves[0].target && moves[0].pp == null;
}

export function isRequestMemberAvailable(condition: string): boolean {
    const hp = Number.parseFloat(condition);
    return Number.isFinite(hp) && hp > 0 && !condition.includes("fnt");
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

export function getUsedSwitchIndexes(
    choices: readonly string[],
    partyIndexByRequest?: ReadonlyMap<number, number>
): number[] {
    const used: number[] = [];
    for (const choice of choices) {
        if (!choice.startsWith("switch ")) continue;
        const parsedIndex = Number.parseInt(choice.slice("switch ".length), 10) - 1;
        if (Number.isFinite(parsedIndex) && parsedIndex >= 0) {
            used.push(partyIndexByRequest?.get(parsedIndex) ?? parsedIndex);
        }
    }
    return used;
}
// The UI works with zero-based original team indexes. Showdown receives
// one-based positions from the current request, which change after a switch.
export function availableSwitches(
    request: SimulatorRequest,
    choices: readonly string[],
    partyIndexFor: (requestIndex: number) => number | undefined
): Map<number, number> {
    const options = new Map<number, number>();
    const slot = choices.findIndex(choice => !choice);
    const kind = getRequestKind(request);
    if (slot < 0 || (kind !== "move" && kind !== "switch")) return options;
    const active = request.active?.[slot];
    if (kind === "move" && (active?.trapped || isLockedMoveRequest(active?.moves ?? []))) return options;
    const used = new Set(getUsedSwitchIndexes(choices));
    request.side?.pokemon?.forEach((member, index) => {
        if (member.active || used.has(index) || !isRequestMemberAvailable(member.condition)) return;
        const partyIndex = partyIndexFor(index);
        if (partyIndex !== undefined && partyIndex >= 0) options.set(partyIndex, index + 1);
    });
    return options;
}
