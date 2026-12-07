"use client";

import { decayCombatVisualTimers } from "@/game/battle/animations/effects/combatVisualTimers";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { BattleCenterStage } from "@/components/game/battle-hud/BattleCenterStage";
import { BattlePerspectiveSlot } from "@/components/game/battle-hud/BattlePerspectiveSlot";
import {
    type BattleRenderState,
    getBattleCanvasControlLayout,
    getBattleCanvasSwitchLayout,
    renderBattleScene,
} from "@/game/battle/BattleRenderer";
import { renderBattleVignette } from "@/game/battle/BattleIntroVignette";
import { renderBattleVictoryVignette } from "@/game/battle/BattleVictoryVignette";
import type { BattleCombatant } from "@/game/battle/BattleStats";
import { toFrontSpriteUrl } from "@/game/battle/spriteUtils";
import { Engine } from "@/game/engine/core/Engine";
import { AssetLoader } from "@/game/engine/graphics/AssetLoader";
import { INTRO_VIGNETTE_DURATION } from "@/game/scenes/battle-scene/types";

export interface BattleStageParticipants {
    ownParty: BattleCombatant[];
    enemyParty: BattleCombatant[];
    ownName: string;
    enemyName: string;
}

export interface BattleStageControls {
    locked: boolean;
    onSelectMove: (index: number) => void;
    onSelectTarget: (index: number) => void;
    onRequestSwitch: () => void;
    onSelectSwitch: (partyIndex: number) => void;
    onCancelSwitch: () => void;
}

export interface BattleStageViewProps {
    perspective: "owner" | "guest";
    renderState: BattleRenderState;
    participants: BattleStageParticipants;
    controls: BattleStageControls;
}

export const EMPTY_COMBATANT = {
    hp: 0,
    id: "",
    name: "",
    species: "",
    level: 0,
    ability: "",
    item: "",
    nature: "",
    evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    ivs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    types: [],
    spriteUrl: "",
    maxHp: 0,
    currentHp: 0,
    attack: 0,
    defense: 0,
    specialAttack: 0,
    specialDefense: 0,
    speed: 0,
    moves: [],
    status: "none",
    sleepTurns: 0,
    toxicTurns: 0,
    baseStats: {
        attack: 0,
        defense: 0,
        specialAttack: 0,
        specialDefense: 0,
        speed: 0,
    },
    statStages: {
        attack: 0,
        defense: 0,
        specialAttack: 0,
        specialDefense: 0,
        speed: 0,
    },
} as BattleCombatant;

const EMPTY_MOVE_EFFECT: BattleRenderState["activeMoveEffect"] = {
    moveName: "",
    moveType: "normal",
    moveCategory: "physical",
    boostStat: "attack",
    from: { x: 0, y: 0 },
    to: { x: 0, y: 0 },
    elapsed: 0,
    duration: 0,
};

type VisualTimers = Pick<
    BattleRenderState,
    "shake" | "attackTimer" | "activeMoveEffect" | "introTimer" | "victoryElapsed" | "terrainElapsed"
>;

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

function cloneVisualTimers(state: BattleRenderState): VisualTimers {
    const effect = state.activeMoveEffect;
    return {
        shake: {
            player: [state.shake.player[0], state.shake.player[1]],
            enemy: [state.shake.enemy[0], state.shake.enemy[1]],
        },
        attackTimer: {
            player: [state.attackTimer.player[0], state.attackTimer.player[1]],
            enemy: [state.attackTimer.enemy[0], state.attackTimer.enemy[1]],
        },
        activeMoveEffect: {
            moveName: effect.moveName,
            moveType: effect.moveType,
            moveCategory: effect.moveCategory,
            boostStat: effect.boostStat,
            from: { x: effect.from.x, y: effect.from.y },
            to: { x: effect.to.x, y: effect.to.y },
            elapsed: effect.elapsed,
            duration: effect.duration,
        },
        terrainElapsed: state.terrainElapsed ?? 0,
        introTimer: state.introTimer > 0 ? state.introTimer : 0,
        victoryElapsed: state.victoryElapsed > 0 ? state.victoryElapsed : 0,
    };
}

function stepVisualTimers(timers: VisualTimers, delta: number): void {
    decayCombatVisualTimers(timers.shake, timers.attackTimer, delta);

    if (timers.activeMoveEffect.duration > 0) {
        const nextElapsed = timers.activeMoveEffect.elapsed + delta;
        if (nextElapsed >= timers.activeMoveEffect.duration) {
            timers.activeMoveEffect = {
                ...EMPTY_MOVE_EFFECT,
                from: { x: 0, y: 0 },
                to: { x: 0, y: 0 },
            };
        } else {
            timers.activeMoveEffect.elapsed = nextElapsed;
        }
    }

    timers.introTimer = Math.max(0, timers.introTimer - delta);
}

function buildSpriteEntries(participants: BattleStageParticipants) {
    const { ownParty, enemyParty } = participants;
    const firstOwn = ownParty[0];
    const firstEnemy = enemyParty[0];
    const ownLeaderSrc = firstOwn ? firstOwn.spriteUrl : "";
    const enemyLeaderSrc = firstEnemy ? toFrontSpriteUrl(firstEnemy.spriteUrl) : "";

    return [
        ...ownParty.map((member, index) => ({
            key: `player_${index}`,
            src: member.spriteUrl,
            crossOrigin: "anonymous",
        })),
        ...enemyParty.map((member, index) => ({
            key: `enemy_${index}`,
            src: toFrontSpriteUrl(member.spriteUrl),
            crossOrigin: "anonymous",
        })),
        ...(ownLeaderSrc.trim().length > 0
            ? [
                  {
                      key: "vignette_player_leader",
                      src: ownLeaderSrc,
                      crossOrigin: "anonymous",
                  },
              ]
            : []),
        ...(enemyLeaderSrc.trim().length > 0
            ? [
                  {
                      key: "vignette_enemy_leader",
                      src: enemyLeaderSrc,
                      crossOrigin: "anonymous",
                  },
              ]
            : []),
    ].filter((entry) => entry.src.trim().length > 0);
}

export function BattleStageView({
    perspective,
    renderState,
    participants,
    controls,
}: BattleStageViewProps) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const engineRef = useRef<Engine | null>(null);
    const assetsRef = useRef<AssetLoader | null>(null);
    const timersRef = useRef<VisualTimers>(cloneVisualTimers(renderState));
    const latestRef = useRef({ renderState, participants, controls });

    const [assetsReady, setAssetsReady] = useState(false);
    const [renderError, setRenderError] = useState("");

    latestRef.current = { renderState, participants, controls };

    const spriteSignature = useMemo(() => {
        const ownUrls = participants.ownParty.map((m) => m.spriteUrl).join("|");
        const enemyUrls = participants.enemyParty
            .map((m) => toFrontSpriteUrl(m.spriteUrl))
            .join("|");
        return `${ownUrls}##${enemyUrls}`;
    }, [participants.ownParty, participants.enemyParty]);

    useEffect(() => {
        timersRef.current = cloneVisualTimers(renderState);
    }, [
        renderState.shake,
        renderState.attackTimer,
        renderState.activeMoveEffect,
        renderState.introTimer,
        renderState.activeTerrain,
        renderState.terrainElapsed,
        renderState.victoryElapsed,
    ]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const engine = new Engine(canvas);
        const assets = new AssetLoader();
        const spriteEntries = buildSpriteEntries(latestRef.current.participants);
        let cancelled = false;
        engineRef.current = engine;
        assetsRef.current = assets;

        setAssetsReady(false);
        setRenderError("");

        void assets
            .loadImages(spriteEntries)
            .then(() => {
                if (!cancelled) setAssetsReady(true);
            })
            .catch((error: unknown) => {
                if (!cancelled) {
                    const message =
                        error instanceof Error ? error.message.trim() : "";
                    setRenderError(
                        message.length > 0
                            ? message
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
    }, [spriteSignature]);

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
        let previousTime = -1;

        const renderFrame = (time: number) => {
            const delta =
                previousTime < 0
                    ? 0
                    : Math.min(Math.max(0, (time - previousTime) / 1000), 0.1);
            previousTime = time;

            const { renderState: currentState, participants: currentParticipants } =
                latestRef.current;
            const timers = timersRef.current;

            stepVisualTimers(timers, delta);
            if (currentState.activeTerrain && currentState.activeTerrain !== "none") {
                timers.terrainElapsed = (timers.terrainElapsed ?? 0) + delta;
            }
            const hasDecisiveWinner =
                currentState.winnerSide === "player" ||
                currentState.winnerSide === "enemy";
            if (currentState.phase === "finished" && hasDecisiveWinner) {
                timers.victoryElapsed =
                    (timers.victoryElapsed > 0 ? timers.victoryElapsed : 0) + delta;
            }

            const frameState: BattleRenderState = { ...currentState, ...timers };
            renderBattleScene(
                context,
                engine,
                assets,
                frameState,
                frameState.playerPokeballs,
                frameState.enemyPokeballs
            );

            if (frameState.introTimer > 0) {
                const firstOwn = currentParticipants.ownParty[0];
                const firstEnemy = currentParticipants.enemyParty[0];
                renderBattleVignette(context, assets, {
                    width: frameState.width,
                    height: frameState.height,
                    elapsed: INTRO_VIGNETTE_DURATION - frameState.introTimer,
                    duration: INTRO_VIGNETTE_DURATION,
                    playerLeader: firstOwn ? firstOwn : EMPTY_COMBATANT,
                    enemyLeader: firstEnemy ? firstEnemy : EMPTY_COMBATANT,
                    playerLabel: currentParticipants.ownName,
                    enemyLabel: currentParticipants.enemyName,
                });
            }

            if (
                frameState.phase === "finished" &&
                (frameState.winnerSide === "player" ||
                    frameState.winnerSide === "enemy")
            ) {
                const winnerSide = frameState.winnerSide;
                const playerWon = winnerSide === "player";
                renderBattleVictoryVignette(context, assets, {
                    width: frameState.width,
                    height: frameState.height,
                    elapsed:
                        frameState.victoryElapsed > 0
                            ? frameState.victoryElapsed
                            : 0,
                    winnerLabel: playerWon
                        ? currentParticipants.ownName
                        : currentParticipants.enemyName,
                    winnerSide,
                    featuredPokemon: playerWon
                        ? frameState.player
                        : frameState.enemy,
                    primaryImageKey: playerWon
                        ? "vignette_player_leader"
                        : "vignette_enemy_leader",
                    fallbackImageKey: playerWon
                        ? `player_${frameState.activePlayerIndex}`
                        : `enemy_${frameState.activeEnemyIndex}`,
                });
            }

            frameId = window.requestAnimationFrame(renderFrame);
        };

        frameId = window.requestAnimationFrame(renderFrame);
        return () => window.cancelAnimationFrame(frameId);
    }, [assetsReady]);

    function handlePointerDown(event: PointerEvent<HTMLCanvasElement>): void {
        if (!event.isPrimary || event.button !== 0) return;
        if (event.cancelable) event.preventDefault();
        const { renderState: currentState, controls: currentControls } =
            latestRef.current;
        const isSwitchingPhase = currentState.phase === "switching";

        if (
            !assetsReady ||
            (!isSwitchingPhase && currentControls.locked) ||
            timersRef.current.introTimer > 0
        ) {
            return;
        }

        if (
            currentState.phase !== "choosing" &&
            currentState.phase !== "targeting" &&
            currentState.phase !== "switching"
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

        if (isSwitchingPhase) {
            const options = currentState.switchOptions;
            const canCancel = currentState.canCancelSwitch;
            const switchLayout = getBattleCanvasSwitchLayout(
                canvas.width,
                canvas.height,
                options.length,
                canCancel
            );

            const optionIndex = switchLayout.optionRects.findIndex((optRect) =>
                isInside(x, y, optRect)
            );
            if (optionIndex >= 0) {
                const chosen = options[optionIndex];
                if (chosen && !chosen.disabled) {
                    currentControls.onSelectSwitch(chosen.partyIndex);
                }
                return;
            }

            const cancelRect = switchLayout.cancelRect;
            if (
                cancelRect &&
                cancelRect.width > 0 &&
                cancelRect.height > 0 &&
                isInside(x, y, cancelRect)
            ) {
                currentControls.onCancelSwitch();
            }
            return;
        }

        const isTargeting = currentState.phase === "targeting";
        const optionCount = isTargeting
            ? currentState.targetOptions.length
            : currentState.moves.length;
        const layout = getBattleCanvasControlLayout(
            canvas.width,
            canvas.height,
            optionCount,
            currentState.phase
        );

        const clickedOption = layout.moveRects.findIndex((moveRect) =>
            isInside(x, y, moveRect)
        );
        if (clickedOption >= 0) {
            const chosenMove = currentState.moves[clickedOption];
            if (!isTargeting && chosenMove && chosenMove.disabled) {
                return;
            }
            if (isTargeting) currentControls.onSelectTarget(clickedOption);
            else currentControls.onSelectMove(clickedOption);
            return;
        }

        const switchRect = layout.switchRect;
        if (
            switchRect &&
            switchRect.width > 0 &&
            switchRect.height > 0 &&
            isInside(x, y, switchRect)
        ) {
            currentControls.onRequestSwitch();
        }
    }

    const enemyByIndex = participants.enemyParty[renderState.activeEnemyIndex];
    const activeEnemy = enemyByIndex
        ? enemyByIndex
        : participants.enemyParty[0]
          ? participants.enemyParty[0]
          : EMPTY_COMBATANT;

    const ownByIndex = participants.ownParty[renderState.activePlayerIndex];
    const activeOwn = ownByIndex
        ? ownByIndex
        : participants.ownParty[0]
          ? participants.ownParty[0]
          : EMPTY_COMBATANT;

    return (
        <div className="space-y-2">
            <BattleCenterStage
                className=""
                canvasRef={canvasRef}
                loading={!assetsReady && renderError.length === 0}
                loadingMessage="Carregando sprites da batalha..."
                onPointerDown={handlePointerDown}
                perspective={perspective}
                isSwitching={renderState.phase === "switching"}
            >
                <BattlePerspectiveSlot
                    side="opponent"
                    spriteUrl={activeEnemy.spriteUrl}
                    label={activeEnemy.name}
                    className=""
                />
                <BattlePerspectiveSlot
                    side="player"
                    spriteUrl={activeOwn.spriteUrl}
                    label={activeOwn.name}
                    className=""
                />
            </BattleCenterStage>
            {renderError.length > 0 ? (
                <p
                    role="alert"
                    className="rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-sm text-red-200"
                >
                    {renderError}
                </p>
            ) : null}
        </div>
    );
}