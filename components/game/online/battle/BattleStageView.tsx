"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { BattleCenterStage } from "@/components/game/battle-hud/BattleCenterStage";
import { BattlePerspectiveSlot } from "@/components/game/battle-hud/BattlePerspectiveSlot";
import { type BattleRenderState, renderBattleScene } from "@/game/battle/BattleRenderer";
import { renderBattleVignette } from "@/game/battle/BattleIntroVignette";
import { renderBattleVictoryVignette } from "@/game/battle/BattleVictoryVignette";
import type { BattleCombatant } from "@/game/battle/BattleStats";
import { toFrontSpriteUrl } from "@/game/battle/spriteUtils";
import { Engine } from "@/game/engine/core/Engine";
import { AssetLoader } from "@/game/engine/graphics/AssetLoader";
import { INTRO_VIGNETTE_DURATION } from "@/game/scenes/battle-scene/types";
import {
    buildSpriteEntries,
    cloneVisualTimers,
    stepVisualTimers,
    type VisualTimers,
} from "./typescript/battleStageTimers";
import { dispatchCanvasPointer, toCanvasCoords } from "./typescript/battleStageHitTest";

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
                    setRenderError(
                        error instanceof Error && error.message.trim().length > 0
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
                renderBattleVignette(context, assets, {
                    width: frameState.width,
                    height: frameState.height,
                    elapsed: INTRO_VIGNETTE_DURATION - frameState.introTimer,
                    duration: INTRO_VIGNETTE_DURATION,
                    playerLeader: currentParticipants.ownParty[0] ?? EMPTY_COMBATANT,
                    enemyLeader: currentParticipants.enemyParty[0] ?? EMPTY_COMBATANT,
                    playerLabel: currentParticipants.ownName,
                    enemyLabel: currentParticipants.enemyName,
                });
            }

            const decisiveWinner: "player" | "enemy" | "" =
                frameState.winnerSide === "player" || frameState.winnerSide === "enemy"
                    ? frameState.winnerSide
                    : "";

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
        const { renderState: currentState, controls: currentControls } = latestRef.current;
        if (!assetsReady || currentControls.locked) return;
        if (timersRef.current.introTimer > 0) return;

        const allowedPhase =
            currentState.phase === "choosing" ||
            currentState.phase === "targeting" ||
            currentState.phase === "switching";
        if (!allowedPhase) return;

        const canvas = event.currentTarget;
        const coords = toCanvasCoords(
            event.clientX,
            event.clientY,
            canvas.getBoundingClientRect(),
            canvas.width,
            canvas.height
        );
        if (!coords) return;

        dispatchCanvasPointer({
            x: coords.x,
            y: coords.y,
            canvasWidth: canvas.width,
            canvasHeight: canvas.height,
            renderState: currentState,
            controls: currentControls,
        });
    }

    const activeEnemy =
        participants.enemyParty[renderState.activeEnemyIndex] ??
        participants.enemyParty[0] ??
        EMPTY_COMBATANT;
    const activeOwn =
        participants.ownParty[renderState.activePlayerIndex] ??
        participants.ownParty[0] ??
        EMPTY_COMBATANT;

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
                    className="" />
                <BattlePerspectiveSlot
                    side="player"
                    spriteUrl={activeOwn.spriteUrl}
                    label={activeOwn.name}
                    className="" />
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