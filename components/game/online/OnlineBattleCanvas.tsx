"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { BattleCenterStage } from "@/components/game/battle-hud/BattleCenterStage";
import {
    type BattleRenderState,
    type BattleSide,
    getBattleCanvasControlLayout,
    renderBattleScene,
} from "@/game/battle/BattleRenderer";
import { renderBattleVignette } from "@/game/battle/BattleIntroVignette";
import { renderBattleVictoryVignette } from "@/game/battle/BattleVictoryVignette";
import { BattleMusicController } from "@/game/battle/BattleMusic";
import type { BattleCombatant } from "@/game/battle/BattleStats";
import { toFrontSpriteUrl } from "@/game/battle/spriteUtils";
import { Engine } from "@/game/engine/core/Engine";
import { AssetLoader } from "@/game/engine/graphics/AssetLoader";
import {
    BATTLE_1V1_MUSIC,
    INTRO_VIGNETTE_DURATION,
    VICTORY_MUSIC,
} from "@/game/scenes/battle-scene/types";

interface OnlineBattleCanvasProps {
    renderState: BattleRenderState;
    ownerParty: BattleCombatant[];
    guestParty: BattleCombatant[];
    playerName: string;
    opponentName: string;
    teamPreview: boolean;
    teamPreviewPending: boolean;
    switchMenuVisible: boolean;
    onMoveSelected: (index: number) => void;
    onTargetSelected: (index: number) => void;
    onSwitchRequested: () => void;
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

type AnimatedVisualState = Pick<
    BattleRenderState,
    | "shake"
    | "attackTimer"
    | "activeMoveEffect"
    | "introTimer"
    | "victoryElapsed"
>;

function createAnimatedVisualState(
    state: BattleRenderState
): AnimatedVisualState {
    return {
        shake: {
            player: [...state.shake.player],
            enemy: [...state.shake.enemy],
        },
        attackTimer: {
            player: [...state.attackTimer.player],
            enemy: [...state.attackTimer.enemy],
        },
        activeMoveEffect: state.activeMoveEffect
            ? {
                  ...state.activeMoveEffect,
                  from: { ...state.activeMoveEffect.from },
                  to: { ...state.activeMoveEffect.to },
              }
            : null,
        introTimer: state.introTimer ?? 0,
        victoryElapsed: state.victoryElapsed ?? 0,
    };
}

function advanceVisualTimers(state: AnimatedVisualState, delta: number): void {
    const decrease = (side: BattleSide) => {
        state.shake[side] = state.shake[side].map((time) =>
            Math.max(0, time - delta)
        ) as [number, number];
        state.attackTimer[side] = state.attackTimer[side].map((time) =>
            Math.max(0, time - delta)
        ) as [number, number];
    };
    decrease("player");
    decrease("enemy");

    if (state.activeMoveEffect) {
        const elapsed = state.activeMoveEffect.elapsed + delta;
        if (elapsed >= state.activeMoveEffect.duration) {
            state.activeMoveEffect = null;
        } else {
            state.activeMoveEffect.elapsed = elapsed;
        }
    }

    state.introTimer = Math.max(0, (state.introTimer ?? 0) - delta);
}

export function OnlineBattleCanvas({
    renderState,
    ownerParty,
    guestParty,
    playerName,
    opponentName,
    teamPreview,
    teamPreviewPending,
    switchMenuVisible,
    onMoveSelected,
    onTargetSelected,
    onSwitchRequested,
}: OnlineBattleCanvasProps) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const engineRef = useRef<Engine | null>(null);
    const assetsRef = useRef<AssetLoader | null>(null);
    const musicRef = useRef<BattleMusicController | null>(null);
    const animationStateRef = useRef(createAnimatedVisualState(renderState));
    const renderDataRef = useRef({
        renderState,
        teamPreview,
        teamPreviewPending,
        switchMenuVisible,
        playerName,
        opponentName,
        guestParty,
        ownerParty,
    });
    const [assetsReady, setAssetsReady] = useState(false);
    const [renderError, setRenderError] = useState<string | null>(null);
    renderDataRef.current = {
        renderState,
        teamPreview,
        teamPreviewPending,
        switchMenuVisible,
        playerName,
        opponentName,
        guestParty,
        ownerParty,
    };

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
                ...(guestParty[0]?.spriteUrl
                    ? [
                          {
                              key: "vignette_player_leader",
                              src: guestParty[0].spriteUrl,
                          },
                      ]
                    : []),
                ...(ownerParty[0]?.spriteUrl
                    ? [
                          {
                              key: "vignette_enemy_leader",
                              src: toFrontSpriteUrl(ownerParty[0].spriteUrl),
                          },
                      ]
                    : []),
            ]
                .filter((entry) => Boolean(entry.src))
                .map((entry) => ({ ...entry, crossOrigin: "anonymous" })),
        [ownerParty, guestParty]
    );

    useEffect(() => {
        const music = new BattleMusicController();
        musicRef.current = music;
        return () => {
            music.destroy();
            musicRef.current = null;
        };
    }, []);

    const musicMode =
        renderState.phase === "finished"
            ? renderState.winnerSide
                ? "victory"
                : "stopped"
            : "battle";

    useEffect(() => {
        const music = musicRef.current;
        if (!music) return;
        if (musicMode === "stopped") {
            music.stop();
            return;
        }

        const track = musicMode === "victory" ? VICTORY_MUSIC : BATTLE_1V1_MUSIC;
        music.playLoop(track.src, {
            volume: track.volume,
            startAt: "startAt" in track ? track.startAt : undefined,
            loopStart: track.loopStart,
            loopEnd: track.loopEnd,
        });
    }, [musicMode]);

    useEffect(() => {
        animationStateRef.current = createAnimatedVisualState(renderState);
    }, [
        renderState.shake,
        renderState.attackTimer,
        renderState.activeMoveEffect,
        renderState.introTimer,
        renderState.victoryElapsed,
    ]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const engine = new Engine(canvas);
        const assets = new AssetLoader();
        let cancelled = false;
        engineRef.current = engine;
        assetsRef.current = assets;

        setAssetsReady(false);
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

        let frameId = 0;
        let previousTime: number | null = null;
        const renderFrame = (time: number) => {
            const delta =
                previousTime === null
                    ? 0
                    : Math.min(Math.max(0, (time - previousTime) / 1000), 0.1);
            previousTime = time;

            const data = renderDataRef.current;
            const visuals = animationStateRef.current;
            advanceVisualTimers(visuals, delta);
            if (
                data.renderState.phase === "finished" &&
                data.renderState.winnerSide
            ) {
                visuals.victoryElapsed = (visuals.victoryElapsed ?? 0) + delta;
            }

            const state = { ...data.renderState, ...visuals };
            renderBattleScene(context, engine, assets, state);

            if (state.introTimer && state.introTimer > 0) {
                renderBattleVignette(context, assets, {
                    width: state.width,
                    height: state.height,
                    elapsed: INTRO_VIGNETTE_DURATION - state.introTimer,
                    duration: INTRO_VIGNETTE_DURATION,
                    playerLeader: data.guestParty[0],
                    enemyLeader: data.ownerParty[0],
                    playerLabel: data.playerName,
                    enemyLabel: data.opponentName,
                });
            }

            if (state.phase === "finished" && state.winnerSide) {
                const playerWon = state.winnerSide === "player";
                renderBattleVictoryVignette(context, assets, {
                    width: state.width,
                    height: state.height,
                    elapsed: state.victoryElapsed ?? 0,
                    winnerLabel: playerWon ? data.playerName : data.opponentName,
                    winnerSide: state.winnerSide,
                    featuredPokemon: playerWon ? state.player : state.enemy,
                    primaryImageKey: playerWon
                        ? "vignette_player_leader"
                        : "vignette_enemy_leader",
                    fallbackImageKey: playerWon
                        ? `player_${state.activePlayerIndex}`
                        : `enemy_${state.activeEnemyIndex}`,
                });
            }

            frameId = window.requestAnimationFrame(renderFrame);
        };

        frameId = window.requestAnimationFrame(renderFrame);
        return () => window.cancelAnimationFrame(frameId);
    }, [assetsReady]);

    function handlePointerDown(event: PointerEvent<HTMLCanvasElement>): void {
        if (
            !assetsReady ||
            teamPreview ||
            teamPreviewPending ||
            switchMenuVisible ||
            (animationStateRef.current.introTimer ?? 0) > 0
        ) {
            return;
        }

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