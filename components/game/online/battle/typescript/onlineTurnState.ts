import type { HudState } from "@/components/game/battle-hud/types";
import type { SimulatorRequest } from "@/game/battle/pokemonShowdownSimulator";

export type OnlineTurnStage =
    | "finished"
    | "switching"
    | "targeting"
    | "choosing"
    | "waiting"
    | "executing";

interface ResolveTurnStageParams {
    isGuest: boolean;
    battlePhase: HudState["phase"];
    request: SimulatorRequest | null;
    isFinished: boolean;
    alreadySubmitted: boolean;
    canChoose: boolean;
    hasPendingTarget: boolean;
    isSwitching: boolean;
}

export function resolveOnlineTurnStage(params: ResolveTurnStageParams): {
    stage: OnlineTurnStage;
    locked: boolean;
} {
    if (params.isFinished || params.battlePhase === "finished") {
        return { stage: "finished", locked: true };
    }

    if (params.isSwitching) {
        return { stage: "switching", locked: params.alreadySubmitted };
    }

    if (params.alreadySubmitted) {
        return { stage: "waiting", locked: true };
    }

    const canActNow = Boolean(params.request) && params.canChoose;
    if (canActNow) {
        return {
            stage: params.hasPendingTarget ? "targeting" : "choosing",
            locked: false,
        };
    }

    if (params.isGuest) {
        return { stage: "waiting", locked: true };
    }

    return {
        stage: params.battlePhase === "executing" ? "executing" : "waiting",
        locked: true,
    };
}