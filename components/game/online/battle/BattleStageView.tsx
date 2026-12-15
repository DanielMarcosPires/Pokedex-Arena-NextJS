"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { BattleArenaStage, type BattleRoomActions } from "../../game-canvas/BattleArenaStage";
import type { HudState } from "../../battle-hud/types";
import type { BattleRenderState } from "@/game/battle/BattleRenderer";
import { buildSpriteEntries, renderBattleFrame, type BattleStageParticipants } from "@/game/battle/rendering/battleFrame";
import { readChoosingInput } from "@/game/scenes/emitBattleState/battleInput";
import type { BattleCombatant } from "@/game/battle/BattleStats";
import { toFrontSpriteUrl } from "@/game/battle/spriteUtils";
import { Engine } from "@/game/engine/core/Engine";
import { AssetLoader } from "@/game/engine/graphics/AssetLoader";
import {
    cloneVisualTimers,
    stepVisualTimers,
    type VisualTimers,
} from "./utils/battleStageTimers";
import { dispatchCanvasPointer, toCanvasCoords, type BattleStageControls } from "@/game/battle/rendering/battleCanvasInput";

export interface BattleStageViewProps {
    hud: HudState;
    room: BattleRoomActions;
    onBack: () => void;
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
    hud, room, onBack,
    renderState,
    participants,
    controls,
}: BattleStageViewProps) {
    const cursor = useRef(0);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const engineRef = useRef<Engine | null>(null);
    const assetsRef = useRef<AssetLoader | null>(null);
    const timersRef = useRef<VisualTimers>(cloneVisualTimers(renderState));
    const latestRef = useRef({ renderState, participants, controls });

    const [assetsReady, setAssetsReady] = useState(false);
    const [renderError, setRenderError] = useState("");

    useLayoutEffect(() => {
        cursor.current = 0;
    }, [renderState.phase, renderState.statusMessage]);

    useLayoutEffect(() => {
        const previous = latestRef.current.renderState;
        if (renderState !== previous) {
            const timers = cloneVisualTimers(renderState);
            // The guest mounts before the first snapshot starts the intro.
            if (previous.introTimer > 0) {
                timers.introTimer = Math.min(timersRef.current.introTimer, timers.introTimer);
            }
            if (previous.phase === "finished" && renderState.phase === "finished") {
                timers.victoryElapsed = Math.max(timersRef.current.victoryElapsed, timers.victoryElapsed);
            }
            timersRef.current = timers;
        }
        latestRef.current = { renderState, participants, controls };
    }, [renderState, participants, controls]);

    const spriteSignature = useMemo(() => {
        const ownUrls = participants.ownParty.map((m) => m.spriteUrl).join("|");
        const enemyUrls = participants.enemyParty
            .map((m) => toFrontSpriteUrl(m.spriteUrl))
            .join("|");
        return `${ownUrls}##${enemyUrls}`;
    }, [participants.ownParty, participants.enemyParty]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const engine = new Engine(canvas);
        engine.input.attach(window);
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
            if (currentState.activeTerrain !== "none") timers.terrainElapsed = (timers.terrainElapsed ?? 0) + delta;
            const hasDecisiveWinner =
                currentState.winnerSide === "player" ||
                currentState.winnerSide === "enemy";
            if (currentState.phase === "finished" && hasDecisiveWinner) {
                timers.victoryElapsed =
                    (timers.victoryElapsed > 0 ? timers.victoryElapsed : 0) + delta;
            }

            const frameState: BattleRenderState = { ...currentState, ...timers };
            if (frameState.introTimer <= 0 && !frameState.controlsLocked &&
                (frameState.phase === "choosing" || frameState.phase === "targeting")) {
                const input = readChoosingInput(engine.input, cursor.current, frameState.moves.length);
                if (input.type === "select") cursor.current = input.index;
                if (input.type === "confirm") {
                    const controls = latestRef.current.controls;
                    if (frameState.phase === "targeting") controls.onSelectTarget(cursor.current);
                    else controls.onSelectMove(cursor.current);
                }
            }
            engine.input.endFrame();
            frameState.selectedMoveIndex = cursor.current;
            renderBattleFrame(context, engine, assets, frameState, currentParticipants);

            frameId = window.requestAnimationFrame(renderFrame);
        };

        frameId = window.requestAnimationFrame(renderFrame);
        return () => window.cancelAnimationFrame(frameId);
    }, [assetsReady]);

    function handlePointerDown(event: PointerEvent<HTMLCanvasElement>): void {
        if (!event.isPrimary || event.button !== 0) return;
        if (event.cancelable) event.preventDefault();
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

    return (
        <BattleArenaStage
            canvasRef={canvasRef}
            hud={hud}
            room={{ ...room, error: renderError || room.error }}
            loading={!assetsReady && !renderError}
            onPointerDown={handlePointerDown}
            onBack={onBack}
        />
    );
}
