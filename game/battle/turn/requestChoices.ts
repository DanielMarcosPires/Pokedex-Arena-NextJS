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

    const activeCount = request.active ? request.active.length : 0;
    const forceSwitch = request.forceSwitch;
    const count = Math.max(activeCount, forceSwitch ? forceSwitch.length : 0);

    if (count === 0) {
        return [];
    }

    const forced = kind === "switch";
    let reserves = (request.side?.pokemon ?? []).filter(p => !p.active && !p.condition.includes("fnt") && Number.parseFloat(p.condition) > 0).length;
    const activeMembers = (request.side?.pokemon ?? []).filter(p => p.active);
    return Array.from({ length: count }, (_, index) => {
        if (forced) {
            if (!forceSwitch?.[index] || reserves <= 0) return "pass";
            reserves--;
            return "";
        }
        const member = activeMembers[index];
        const fainted = member && (member.condition.includes("fnt") || Number.parseFloat(member.condition) === 0);
        return request.active?.[index] && !fainted ? "" : "pass";
    });
}

