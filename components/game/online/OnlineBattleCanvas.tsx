"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { BattleCenterStage } from "@/components/game/battle-hud/BattleCenterStage";
import type { BattleRenderState } from "@/game/battle/BattleRenderer";
import {
    getArenaLayout,
    getBattleCanvasControlLayout,
    renderBattleScene,
} from "@/game/battle/BattleRenderer";
import type { BattleCombatant } from "@/game/battle/BattleStats";
import { toFrontSpriteUrl } from "@/game/battle/spriteUtils";
import { Engine } from "@/game/engine/core/Engine";
import { AssetLoader } from "@/game/engine/graphics/AssetLoader";

export interface OnlineSwitchOption {
    partyIndex: number;
    name: string;
    currentHp: number;
    maxHp: number;
    disabled: boolean;
}

interface OnlineBattleCanvasProps {
    renderState: BattleRenderState;
    ownerParty: BattleCombatant[];
    guestParty: BattleCombatant[];
    teamPreview: boolean;
    teamPreviewPending: boolean;
    switchMenuVisible: boolean;
    switchTitle: string;
    switchOptions: OnlineSwitchOption[];
    canPassSwitch: boolean;
    canCancelSwitch: boolean;
    onMoveSelected: (index: number) => void;
    onTargetSelected: (index: number) => void;
    onSwitchRequested: () => void;
    onSwitchSelected: (partyIndex: number) => void;
    onPassSwitch: () => void;
    onSwitchMenuClosed: () => void;
    onTeamPreviewConfirmed: () => void;
}

const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 480;
const TEAM_PREVIEW_BUTTON = {
    x: 16,
    y: getArenaLayout(CANVAS_WIDTH, CANVAS_HEIGHT).arenaHeight + 28,
    width: CANVAS_WIDTH - 32,
    height: 84,
};
const SWITCH_PANEL_TOP =
    CANVAS_HEIGHT - getArenaLayout(CANVAS_WIDTH, CANVAS_HEIGHT).hudHeight;
const SWITCH_PASS_BUTTON = {
    x: 16,
    y: SWITCH_PANEL_TOP + 38,
    width: CANVAS_WIDTH - 32,
    height: 76,
};
const SWITCH_BACK_BUTTON = {
    x: CANVAS_WIDTH - 100,
    y: SWITCH_PANEL_TOP + 4,
    width: 84,
    height: 22,
};

function getSwitchOptionRects(count: number) {
    const columns = 3;
    const gap = 6;
    const width = (CANVAS_WIDTH - 32 - gap * (columns - 1)) / columns;
    return Array.from({ length: count }, (_, index) => ({
        x: 16 + (index % columns) * (width + gap),
        y: SWITCH_PANEL_TOP + 30 + Math.floor(index / columns) * 48,
        width,
        height: 42,
    }));
}

function isInside(
    x: number,
    y: number,
    rect: { x: number; y: number; width: number; height: number }
): boolean {
    return (
        x >= rect.x &&
        x <= rect.x + rect.width &&
        y >= rect.y &&
        y <= rect.y + rect.height
    );
}

export function OnlineBattleCanvas({
    renderState,
    ownerParty,
    guestParty,
    teamPreview,
    teamPreviewPending,
    switchMenuVisible,
    switchTitle,
    switchOptions,
    canPassSwitch,
    canCancelSwitch,
    onMoveSelected,
    onTargetSelected,
    onSwitchRequested,
    onSwitchSelected,
    onPassSwitch,
    onSwitchMenuClosed,
    onTeamPreviewConfirmed,
}: OnlineBattleCanvasProps) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const engineRef = useRef<Engine | null>(null);
    const assetsRef = useRef<AssetLoader | null>(null);
    const [assetsReady, setAssetsReady] = useState(false);
    const [renderError, setRenderError] = useState<string | null>(null);
    const spriteEntries = useMemo(
        () =>
            [
                ...guestParty.map((member, index) => ({
                    key: `player_${index}`,
                    src: member.spriteUrl,
                })),
                ...ownerParty.map((member, index) => ({
                    key: `enemy_${index}`,
                    src: toFrontSpriteUrl(member.spriteUrl),
                })),
            ]
                .filter((entry) => Boolean(entry.src))
                .map((entry) => ({ ...entry, crossOrigin: "anonymous" })),
        [ownerParty, guestParty]
    );

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const engine = new Engine(canvas);
        const assets = new AssetLoader();
        let cancelled = false;
        engineRef.current = engine;
        assetsRef.current = assets;

        void assets
            .loadImages(spriteEntries)
            .then(() => {
                if (!cancelled) setAssetsReady(true);
            })
            .catch((error: unknown) => {
                if (!cancelled) {
                    setRenderError(
                        error instanceof Error
                            ? error.message
                            : "Não foi possível carregar os sprites da batalha."
                    );
                }
            });

        return () => {
            cancelled = true;
            engine.stop();
            assets.clear();
            engineRef.current = null;
            assetsRef.current = null;
        };
    }, [spriteEntries]);

    useEffect(() => {
        const canvas = canvasRef.current;
        const engine = engineRef.current;
        const assets = assetsRef.current;
        if (!assetsReady || !canvas || !engine || !assets) return;

        const context = canvas.getContext("2d");
        if (!context) {
            setRenderError("Não foi possível inicializar o canvas da batalha.");
            return;
        }

        renderBattleScene(context, engine, assets, renderState);
        if (teamPreview) {
            engine.renderer.drawRect(
                TEAM_PREVIEW_BUTTON.x,
                TEAM_PREVIEW_BUTTON.y,
                TEAM_PREVIEW_BUTTON.width,
                TEAM_PREVIEW_BUTTON.height,
                teamPreviewPending ? "#334155" : "#312e81",
                teamPreviewPending ? "#64748b" : "#a78bfa",
                2
            );
            engine.renderer.drawText(
                teamPreviewPending ? "CONFIRMANDO EQUIPE..." : "CONFIRMAR EQUIPE",
                TEAM_PREVIEW_BUTTON.x + TEAM_PREVIEW_BUTTON.width / 2,
                TEAM_PREVIEW_BUTTON.y + 32,
                {
                    color: "#f8fafc",
                    font: "bold 18px sans-serif",
                    align: "center",
                }
            );
        }

        if (switchMenuVisible) {
            engine.renderer.drawRect(
                0,
                SWITCH_PANEL_TOP,
                CANVAS_WIDTH,
                CANVAS_HEIGHT - SWITCH_PANEL_TOP,
                "#0f172a",
                "#475569",
                2
            );
            engine.renderer.drawText(switchTitle, 16, SWITCH_PANEL_TOP + 6, {
                color: "#f8fafc",
                font: "bold 13px sans-serif",
            });
            if (canCancelSwitch) {
                engine.renderer.drawRect(
                    SWITCH_BACK_BUTTON.x,
                    SWITCH_BACK_BUTTON.y,
                    SWITCH_BACK_BUTTON.width,
                    SWITCH_BACK_BUTTON.height,
                    "#1e293b",
                    "#64748b"
                );
                engine.renderer.drawText(
                    "VOLTAR",
                    SWITCH_BACK_BUTTON.x + SWITCH_BACK_BUTTON.width / 2,
                    SWITCH_BACK_BUTTON.y + 4,
                    {
                        color: "#cbd5e1",
                        font: "bold 10px sans-serif",
                        align: "center",
                    }
                );
            }

            const optionRects = getSwitchOptionRects(switchOptions.length);
            switchOptions.forEach((option, index) => {
                const optionRect = optionRects[index];
                if (!optionRect) return;
                engine.renderer.drawRect(
                    optionRect.x,
                    optionRect.y,
                    optionRect.width,
                    optionRect.height,
                    option.disabled ? "#1e293b" : "#172554",
                    option.disabled ? "#475569" : "#60a5fa"
                );
                const sprite = assets.getImage(`player_${option.partyIndex}`);
                if (sprite) {
                    engine.renderer.drawImage(sprite, {
                        x: optionRect.x + 22,
                        y: optionRect.y + optionRect.height / 2,
                        width: 34,
                        height: 34,
                        centered: true,
                        alpha: option.disabled ? 0.4 : 1,
                    });
                }
                engine.renderer.drawText(
                    option.name,
                    optionRect.x + 44,
                    optionRect.y + 5,
                    {
                        color: option.disabled ? "#94a3b8" : "#f8fafc",
                        font: "bold 11px sans-serif",
                    }
                );
                engine.renderer.drawText(
                    `${Math.max(0, option.currentHp)}/${option.maxHp} HP`,
                    optionRect.x + 44,
                    optionRect.y + 23,
                    {
                        color: option.disabled ? "#64748b" : "#bfdbfe",
                        font: "10px sans-serif",
                    }
                );
            });

            if (canPassSwitch) {
                engine.renderer.drawRect(
                    SWITCH_PASS_BUTTON.x,
                    SWITCH_PASS_BUTTON.y,
                    SWITCH_PASS_BUTTON.width,
                    SWITCH_PASS_BUTTON.height,
                    "#422006",
                    "#fbbf24",
                    2
                );
                engine.renderer.drawText(
                    "SEM RESERVAS - PASSAR",
                    CANVAS_WIDTH / 2,
                    SWITCH_PASS_BUTTON.y + 30,
                    {
                        color: "#fef3c7",
                        font: "bold 15px sans-serif",
                        align: "center",
                    }
                );
            }
        }
    }, [
        assetsReady,
        renderState,
        teamPreview,
        teamPreviewPending,
        switchMenuVisible,
        switchTitle,
        switchOptions,
        canPassSwitch,
        canCancelSwitch,
    ]);

    function handlePointerDown(event: PointerEvent<HTMLCanvasElement>): void {
        if (!assetsReady || teamPreviewPending) return;

        const canvas = event.currentTarget;
        const rect = canvas.getBoundingClientRect();
        const scale = Math.min(
            rect.width / canvas.width,
            rect.height / canvas.height
        );
        if (scale <= 0) return;

        const offsetX = (rect.width - canvas.width * scale) / 2;
        const offsetY = (rect.height - canvas.height * scale) / 2;
        const x = (event.clientX - rect.left - offsetX) / scale;
        const y = (event.clientY - rect.top - offsetY) / scale;

        if (teamPreview) {
            if (isInside(x, y, TEAM_PREVIEW_BUTTON)) onTeamPreviewConfirmed();
            return;
        }

        if (switchMenuVisible) {
            if (canCancelSwitch && isInside(x, y, SWITCH_BACK_BUTTON)) {
                onSwitchMenuClosed();
                return;
            }
            if (canPassSwitch && isInside(x, y, SWITCH_PASS_BUTTON)) {
                onPassSwitch();
                return;
            }
            const selectedOption = getSwitchOptionRects(switchOptions.length).findIndex(
                (optionRect, index) =>
                    !switchOptions[index]?.disabled && isInside(x, y, optionRect)
            );
            if (selectedOption >= 0) {
                const option = switchOptions[selectedOption];
                if (option) onSwitchSelected(option.partyIndex);
            }
            return;
        }

        if (
            renderState.phase !== "choosing" &&
            renderState.phase !== "targeting" &&
            renderState.phase !== "switching"
        ) {
            return;
        }

        const isTargeting = renderState.phase === "targeting";
        const layout = getBattleCanvasControlLayout(
            canvas.width,
            canvas.height,
            isTargeting
                ? renderState.targetOptions?.length ?? 0
                : renderState.moves?.length ?? 0,
            renderState.phase
        );
        const clickedOption = layout.moveRects.findIndex((moveRect) =>
            isInside(x, y, moveRect)
        );
        if (clickedOption >= 0) {
            if (!isTargeting && renderState.moves?.[clickedOption]?.disabled) {
                return;
            }
            if (isTargeting) onTargetSelected(clickedOption);
            else onMoveSelected(clickedOption);
            return;
        }

        if (layout.switchRect && isInside(x, y, layout.switchRect)) {
            onSwitchRequested();
        }
    }

    return (
        <div className="space-y-2">
            <BattleCenterStage
                canvasRef={canvasRef}
                loading={!assetsReady && !renderError}
                loadingMessage="Carregando sprites da batalha..."
                onPointerDown={handlePointerDown}
            />
            {renderError && (
                <p
                    role="alert"
                    className="rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-sm text-red-200"
                >
                    {renderError}
                </p>
            )}
        </div>
    );
}
