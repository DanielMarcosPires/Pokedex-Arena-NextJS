import {
    renderTerrainEffect,
    type BattleTerrain,
} from "../animations/effects/TerrainEffects";

import type { Engine } from "@/game/engine/core/Engine";
import type { AssetLoader } from "@/game/engine/graphics/AssetLoader";
import { renderDebugCrop, renderMoveEffect, type Point2D } from "../animations/moves/MoveEffects";
import type { BattleMove, StatBoostTarget } from "../BattleRules";
import type { BattleCombatant, CanvasPokeballState } from "../../scenes/BattleScene";
import {
    getArenaLayout,
    type ArenaLayout,
    type BattleCanvasControlLayout,
    type BattleCanvasRect,
    type BattleCanvasSwitchLayout,
    type BattleSwitchOption,
    type BattleTargetOption,
} from "./battleRendererLayout";
import {
    drawCanvasControls,
    drawCanvasSwitchModal,
    drawHpBox,
    drawTurnIndicator,
    drawTerrainIndicator,
} from "./battleHudCanvas";

export type BattleSide = "player" | "enemy";
export type BattleWinnerSide = BattleSide | "none";
export type RendererPhase =
    | "choosing"
    | "targeting"
    | "executing"
    | "switching"
    | "finished";

export interface RenderedMoveEffect {
    moveName: string;
    moveType: string;
    moveCategory: "physical" | "special" | "status";
    boostStat: StatBoostTarget;
    from: Point2D;
    to: Point2D;
    elapsed: number;
    duration: number;
}

export interface BattleRenderState {
    width: number;
    height: number;

    currentTurn?: number;

    activeTerrain?: BattleTerrain;
    terrainElapsed?: number;

    terrainRemainingTurns?: number;


    phase: RendererPhase;
    statusMessage: string;
    selectedMoveName: string;
    activePlayerIndex: number;
    activeEnemyIndex: number;
    player: BattleCombatant;
    enemy: BattleCombatant;
    playerSecond: BattleCombatant;
    enemySecond: BattleCombatant;
    activePlayerSecondIndex: number;
    activeEnemySecondIndex: number;
    isDoubles: boolean;
    isGuestControl: boolean;
    targetOptions: BattleTargetOption[];
    switchOptions: BattleSwitchOption[];
    canCancelSwitch: boolean;
    moves: BattleMove[];
    selectedMoveIndex: number;
    canvasControlsVisible: boolean;
    moveTargetTypes: string[];
    moveTargetTypesSecond: string[];
    playerPokeballs: CanvasPokeballState[];
    enemyPokeballs: CanvasPokeballState[];
    shake: Record<BattleSide, [number, number]>;
    attackTimer: Record<BattleSide, [number, number]>;
    activeMoveEffect: RenderedMoveEffect;
    introTimer: number;
    victoryElapsed: number;
    winnerSide: BattleWinnerSide;
    controlsLocked: boolean;
}

export type {
    ArenaLayout,
    BattleCanvasControlLayout,
    BattleCanvasRect,
    BattleCanvasSwitchLayout,
    BattleSwitchOption,
    BattleTargetOption,
};
export {
    getArenaLayout,
    getBattleCanvasControlLayout,
    getBattleCanvasSwitchLayout,
} from "./battleRendererLayout";
export { drawPartyPokeballsInBox } from "./battleHudCanvas";

const EMPTY_POKEBALLS: CanvasPokeballState[] = [];

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOwn(record: Record<string, unknown>, key: string): boolean {
    return Object.prototype.hasOwnProperty.call(record, key);
}

function readFiniteNumber(value: unknown, fallback: number): number {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function readNonEmptyString(value: unknown, fallback: string): string {
    if (typeof value !== "string") {
        return fallback;
    }
    const clean = value.trim();
    return clean.length > 0 ? clean : fallback;
}

function isHtmlImageElement(img: unknown): img is HTMLImageElement {
    return typeof HTMLImageElement !== "undefined" && img instanceof HTMLImageElement;
}

function readSidePair(
    shakeRecord: unknown,
    side: BattleSide
): [number, number] {
    if (!isRecord(shakeRecord) || !hasOwn(shakeRecord, side)) {
        return [0, 0];
    }
    const pair = shakeRecord[side];
    if (!Array.isArray(pair) || pair.length < 2) {
        return [0, 0];
    }
    return [
        readFiniteNumber(pair[0], 0),
        readFiniteNumber(pair[1], 0),
    ];
}

function getLungeOffset(
    timer: number,
    maxDuration: number,
    dirX: number,
    dirY: number
): Point2D {
    if (timer <= 0 || maxDuration <= 0) {
        return { x: 0, y: 0 };
    }

    const progress = 1 - timer / maxDuration;
    const wave = Math.sin(progress * Math.PI);
    return {
        x: wave * 28 * dirX,
        y: wave * 14 * dirY,
    };
}

function isEarthquakeMove(moveName: string): boolean {
    const slug = moveName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
    return (
        slug.includes("earthquake") ||
        slug.includes("magnitude") ||
        slug.includes("quake")
    );
}

function getScreenShakeOffset(activeMoveEffect: RenderedMoveEffect): Point2D {
    const cleanName = readNonEmptyString(activeMoveEffect.moveName, "");
    if (cleanName.length === 0 || !isEarthquakeMove(cleanName)) {
        return { x: 0, y: 0 };
    }

    const rawDuration = readFiniteNumber(activeMoveEffect.duration, 0);
    const duration = rawDuration > 0 ? rawDuration : 1;
    const elapsed = readFiniteNumber(activeMoveEffect.elapsed, 0);
    const t = Math.max(0, Math.min(1, elapsed / duration));
    const envelope = Math.sin(t * Math.PI);

    return {
        x: Math.sin(t * 95) * 10 * envelope,
        y: Math.cos(t * 80) * 6 * envelope,
    };
}

export function renderBattleScene(
    ctx: CanvasRenderingContext2D,
    engine: Engine,
    assets: AssetLoader,
    state: BattleRenderState,
    playerPokeballs: CanvasPokeballState[],
    enemyPokeballs: CanvasPokeballState[]
): void {
    const renderer = engine.renderer;
    const width = Math.max(0, readFiniteNumber(state.width, 0));
    const height = Math.max(0, readFiniteNumber(state.height, 0));

    const player = state.player;
    const enemy = state.enemy;
    const playerSecond = state.playerSecond;
    const enemySecond = state.enemySecond;

    const playerName = readNonEmptyString(player.name, "");
    const enemyName = readNonEmptyString(enemy.name, "");
    const playerSecondName = readNonEmptyString(playerSecond.name, "");
    const enemySecondName = readNonEmptyString(enemySecond.name, "");

    const playerHp = readFiniteNumber(player.currentHp, 0);
    const enemyHp = readFiniteNumber(enemy.currentHp, 0);
    const playerSecondHp = readFiniteNumber(playerSecond.currentHp, 0);
    const enemySecondHp = readFiniteNumber(enemySecond.currentHp, 0);

    const hasValidSecondSlot =
        state.activePlayerSecondIndex >= 0 || state.activeEnemySecondIndex >= 0;
    const isDoubles = Boolean(state.isDoubles) && hasValidSecondSlot;
    const layout = getArenaLayout(width, height);
    const hudHeight = readFiniteNumber(layout.hudHeight, 0);
    const arenaHeight = readFiniteNumber(layout.arenaHeight, 0);
    const playerPosX = isRecord(layout.playerPos)
        ? readFiniteNumber(layout.playerPos.x, 0)
        : 0;
    const playerPosY = isRecord(layout.playerPos)
        ? readFiniteNumber(layout.playerPos.y, 0)
        : 0;
    const enemyPosX = isRecord(layout.enemyPos)
        ? readFiniteNumber(layout.enemyPos.x, 0)
        : 0;
    const enemyPosY = isRecord(layout.enemyPos)
        ? readFiniteNumber(layout.enemyPos.y, 0)
        : 0;

    const resolvedPlayerPokeballs =
        Array.isArray(playerPokeballs) && playerPokeballs.length > 0
            ? playerPokeballs
            : Array.isArray(state.playerPokeballs)
                ? state.playerPokeballs
                : EMPTY_POKEBALLS;
    const resolvedEnemyPokeballs =
        Array.isArray(enemyPokeballs) && enemyPokeballs.length > 0
            ? enemyPokeballs
            : Array.isArray(state.enemyPokeballs)
                ? state.enemyPokeballs
                : EMPTY_POKEBALLS;

    const enemyShake = readSidePair(state.shake, "enemy");
    const playerShake = readSidePair(state.shake, "player");
    const enemyAttack = readSidePair(state.attackTimer, "enemy");
    const playerAttack = readSidePair(state.attackTimer, "player");

    const enemyShakeX =
        enemyShake[0] > 0 ? Math.sin(enemyShake[0] * 75) * 6 : 0;
    const enemySecondShakeX =
        enemyShake[1] > 0 ? Math.sin(enemyShake[1] * 75) * 6 : 0;
    const playerShakeX =
        playerShake[0] > 0 ? Math.sin(playerShake[0] * 75) * 6 : 0;
    const playerSecondShakeX =
        playerShake[1] > 0 ? Math.sin(playerShake[1] * 75) * 6 : 0;

    const playerLunge = getLungeOffset(playerAttack[0], 0.28, 1, -1);
    const playerSecondLunge = getLungeOffset(playerAttack[1], 0.28, 1, -1);
    const enemyLunge = getLungeOffset(enemyAttack[0], 0.28, -1, 1);
    const enemySecondLunge = getLungeOffset(enemyAttack[1], 0.28, -1, 1);
    const screenShake = getScreenShakeOffset(state.activeMoveEffect);

    ctx.save();
    ctx.translate(screenShake.x, screenShake.y);

    renderer.clear(width, height, "#1e293b");
    renderer.drawRect(0, 0, width, arenaHeight, "#334155", "#334155");

    // Renderização do terreno.
    renderTerrainEffect(
        ctx,
        state.activeTerrain ?? "none",
        width,
        arenaHeight,
        state.terrainElapsed ?? 0
    );

    renderer.drawRect(0, arenaHeight, width, hudHeight, "#0f172a", "#475569", 2);

    const enemyImg = assets.getImage(`enemy_${state.activeEnemyIndex}`);
    const playerImg = assets.getImage(`player_${state.activePlayerIndex}`);
    const enemySecondImg =
        state.activeEnemySecondIndex >= 0
            ? assets.getImage(`enemy_${state.activeEnemySecondIndex}`)
            : assets.getImage("");
    const playerSecondImg =
        state.activePlayerSecondIndex >= 0
            ? assets.getImage(`player_${state.activePlayerSecondIndex}`)
            : assets.getImage("");

    if (isHtmlImageElement(enemyImg) && enemyHp > 0) {
        renderer.drawImage(enemyImg, {
            x: enemyPosX + enemyShakeX + enemyLunge.x,
            y: enemyPosY + enemyLunge.y,
            width: 116,
            height: 116,
            centered: true,
            flipX: false,
            alpha: 1,
        });
    }

    if (isHtmlImageElement(playerImg) && playerHp > 0) {
        renderer.drawImage(playerImg, {
            x: playerPosX + playerShakeX + playerLunge.x,
            y: playerPosY + playerLunge.y,
            width: 144,
            height: 144,
            centered: true,
            flipX: false,
            alpha: 1,
        });
    }

    if (isHtmlImageElement(enemySecondImg) && enemySecondHp > 0) {
        renderer.drawImage(enemySecondImg, {
            x: width * 0.62 + enemySecondShakeX + enemySecondLunge.x,
            y: enemyPosY + 42 + enemySecondLunge.y,
            width: 96,
            height: 96,
            centered: true,
            flipX: false,
            alpha: 1,
        });
    }

    if (isHtmlImageElement(playerSecondImg) && playerSecondHp > 0) {
        renderer.drawImage(playerSecondImg, {
            x: width * 0.39 + playerSecondShakeX + playerSecondLunge.x,
            y: playerPosY - 20 + playerSecondLunge.y,
            width: 118,
            height: 118,
            centered: true,
            flipX: false,
            alpha: 1,
        });
    }

    const moveEffect = state.activeMoveEffect;
    const moveName = readNonEmptyString(moveEffect.moveName, "");
    const moveDuration = readFiniteNumber(moveEffect.duration, 0);
    if (moveName.length > 0 && moveDuration > 0) {
        renderMoveEffect({
            ctx,
            from: moveEffect.from,
            to: moveEffect.to,
            moveName,
            moveType: readNonEmptyString(moveEffect.moveType, "normal"),
            moveCategory: moveEffect.moveCategory,
            boostStat: moveEffect.boostStat,
            progress: readFiniteNumber(moveEffect.elapsed, 0) / moveDuration,
        });
    }

    const showSingleSidePokeballs = playerSecondName.length === 0;

    if (enemyName.length > 0) {
        drawHpBox(
            ctx,
            renderer,
            24,
            24,
            enemy,
            "enemy",
            showSingleSidePokeballs ? resolvedEnemyPokeballs : EMPTY_POKEBALLS
        );
    }
    if (enemySecondName.length > 0) {
        drawHpBox(
            ctx,
            renderer,
            24,
            isDoubles ? 104 : 24,
            enemySecond,
            "enemy",
            EMPTY_POKEBALLS
        );
    }
    if (playerName.length > 0) {
        drawHpBox(
            ctx,
            renderer,
            width - 254,
            isDoubles ? arenaHeight - 72 : arenaHeight - 96,
            player,
            "player",
            showSingleSidePokeballs ? resolvedPlayerPokeballs : EMPTY_POKEBALLS
        );
    }
    if (playerSecondName.length > 0) {
        drawHpBox(
            ctx,
            renderer,
            width - 254,
            arenaHeight - 144,
            playerSecond,
            "player",
            EMPTY_POKEBALLS
        );
    }

    drawTurnIndicator(
        ctx,
        width,
        state.currentTurn ?? 0
    );
    drawTerrainIndicator(
        ctx,
        width,
        state.activeTerrain ?? "none",
        state.terrainRemainingTurns ?? 0
    );

    if (Boolean(state.canvasControlsVisible)) {
        drawCanvasControls(ctx, renderer, assets, width, height, state);
    }

    if (state.phase === "switching") {
        drawCanvasSwitchModal(ctx, renderer, assets, width, height, state);
    }

    renderDebugCrop(ctx, {
        enabled: false,
        sx: 245,
        sy: 808,
        sw: 24,
        sh: 24,
        scale: 3,
    });

    ctx.restore();
}