import {
    type BattleRenderState,
    getBattleCanvasControlLayout,
    getBattleCanvasSwitchLayout,
} from "./BattleRenderer";

export interface BattleStageControls {
    locked: boolean;
    onSelectMove: (index: number) => void;
    onSelectTarget: (index: number) => void;
    onRequestSwitch: () => void;
    onSelectSwitch: (partyIndex: number) => void;
    onCancelSwitch: () => void;
    onRestart?: () => void;
}

interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
}

export function isInside(x: number, y: number, rect: Rect): boolean {
    if (rect.width <= 0 || rect.height <= 0) return false;
    if (x < rect.x || x > rect.x + rect.width) return false;
    if (y < rect.y || y > rect.y + rect.height) return false;
    return true;
}

export function toCanvasCoords(
    clientX: number,
    clientY: number,
    rect: DOMRect,
    canvasWidth: number,
    canvasHeight: number
): { x: number; y: number } | null {
    const scale = Math.min(rect.width / canvasWidth, rect.height / canvasHeight);
    if (!Number.isFinite(scale) || scale <= 0) return null;

    const offsetX = (rect.width - canvasWidth * scale) / 2;
    const offsetY = (rect.height - canvasHeight * scale) / 2;

    return {
        x: (clientX - rect.left - offsetX) / scale,
        y: (clientY - rect.top - offsetY) / scale,
    };
}

export function dispatchCanvasPointer(params: {
    x: number;
    y: number;
    canvasWidth: number;
    canvasHeight: number;
    renderState: Pick<BattleRenderState, "phase" | "moves" | "targetOptions" | "switchOptions" | "canCancelSwitch">;
    controls: BattleStageControls;
}): void {
    const { x, y, canvasWidth, canvasHeight, renderState, controls } = params;

    if (controls.locked || renderState.phase === "executing") return;
    if (renderState.phase === "finished") {
        const { restartRect } = getBattleCanvasControlLayout(canvasWidth, canvasHeight, 0, "finished");
        if (restartRect && isInside(x, y, restartRect)) controls.onRestart?.();
        return;
    }

    if (renderState.phase === "switching") {
        const options = renderState.switchOptions ?? [];
        const canCancel = Boolean(renderState.canCancelSwitch);
        const switchLayout = getBattleCanvasSwitchLayout(
            canvasWidth,
            canvasHeight,
            options.length,
            canCancel
        );

        const optionIndex = switchLayout.optionRects.findIndex((optRect) =>
            isInside(x, y, optRect)
        );
        if (optionIndex >= 0) {
            const chosen = options[optionIndex];
            if (chosen && !chosen.disabled) {
                controls.onSelectSwitch(chosen.partyIndex);
            }
            return;
        }

        if (switchLayout.cancelRect && isInside(x, y, switchLayout.cancelRect)) {
            controls.onCancelSwitch();
        }
        return;
    }

    const isTargeting = renderState.phase === "targeting";
    const layout = getBattleCanvasControlLayout(
        canvasWidth,
        canvasHeight,
        isTargeting ? renderState.targetOptions?.length ?? 0 : renderState.moves?.length ?? 0,
        renderState.phase
    );

    const clickedOption = layout.moveRects.findIndex((moveRect) => isInside(x, y, moveRect));
    if (clickedOption >= 0) {
        if (!isTargeting && renderState.moves?.[clickedOption]?.disabled) {
            return;
        }
        if (isTargeting) {
            controls.onSelectTarget(clickedOption);
        } else {
            controls.onSelectMove(clickedOption);
        }
        return;
    }

    if (layout.switchRect && isInside(x, y, layout.switchRect)) {
        controls.onRequestSwitch();
    }
}