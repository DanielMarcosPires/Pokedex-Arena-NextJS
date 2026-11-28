import type { Engine } from "@/game/engine/core/Engine";
import type { AssetLoader } from "@/game/engine/graphics/AssetLoader";
import {
    renderDebugCrop,
    renderMoveEffect,
    type Point2D,
} from "./Moves/MoveEffects";
import type { StatBoostTarget } from "./BattleRules";
import type { BattleCombatant, CanvasPokeballState } from "../scenes/BattleScene";

export type BattleSide = "player" | "enemy";
export type RendererPhase = "choosing" | "executing" | "switching" | "finished";

export interface RenderedMoveEffect {
    moveName: string;
    moveType: string;
    moveCategory?: "physical" | "special" | "status";
    boostStat?: StatBoostTarget;
    from: Point2D;
    to: Point2D;
    elapsed: number;
    duration: number;
}

export interface ArenaLayout {
    hudHeight: number;
    arenaHeight: number;
    playerPos: Point2D;
    enemyPos: Point2D;
}

export interface BattleRenderState {
    width: number;
    height: number;
    phase: RendererPhase;
    statusMessage: string;
    selectedMoveName: string;
    activePlayerIndex: number;
    activeEnemyIndex: number;
    player?: BattleCombatant;
    enemy?: BattleCombatant;
    playerPokeballs?: CanvasPokeballState[];
    enemyPokeballs?: CanvasPokeballState[];
    shake: Record<BattleSide, number>;
    attackTimer: Record<BattleSide, number>;
    activeMoveEffect: RenderedMoveEffect | null;
}

export function getArenaLayout(width: number, height: number): ArenaLayout {
    const hudHeight = 96;
    const arenaHeight = height - hudHeight;
    return {
        hudHeight,
        arenaHeight,
        playerPos: { x: 150, y: arenaHeight - 72 },
        enemyPos: { x: width - 165, y: 126 },
    };
}

function getLungeOffset(
    timer: number,
    maxDuration: number,
    dirX: number,
    dirY: number
): Point2D {
    if (timer <= 0 || maxDuration <= 0) return { x: 0, y: 0 };

    const progress = 1 - timer / maxDuration;
    const wave = Math.sin(progress * Math.PI);
    return { x: wave * 28 * dirX, y: wave * 14 * dirY };
}

export function drawPartyPokeballsInBox(
    ctx: CanvasRenderingContext2D,
    states: CanvasPokeballState[],
    startX: number,
    centerY: number,
    options?: { side?: "player" | "enemy"; radius?: number; gap?: number }
): void {
    const isEnemy = options?.side === "enemy";
    const radius = options?.radius ?? 5;
    const gap = options?.gap ?? 14;
    const list = Array.from({ length: 6 }, (_, i) => states[i] ?? "empty");

    ctx.save();

    list.forEach((state, idx) => {
        const cx = startX + idx * gap;
        const isEmpty = state === "empty";
        const isFainted = state === "fainted";
        const isActive = state === "active";

        const topColor = isEmpty
            ? "#334155"
            : isFainted
              ? "#475569"
              : isEnemy
                ? "#fb7185"
                : "#ef4444";

        const strokeColor = isActive
            ? isEnemy
                ? "#fecdd3"
                : "#bae6fd"
            : isEmpty
              ? "#334155"
              : "#cbd5e1";

        ctx.globalAlpha = isEmpty ? 0.35 : isFainted ? 0.45 : 1;

        ctx.beginPath();
        ctx.arc(cx, centerY, radius, Math.PI, 0, false);
        ctx.closePath();
        ctx.fillStyle = topColor;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(cx, centerY, radius, 0, Math.PI, false);
        ctx.closePath();
        ctx.fillStyle = isFainted ? "#1e293b" : "#0f172a";
        ctx.fill();

        ctx.beginPath();
        ctx.arc(cx, centerY, radius, 0, Math.PI * 2);
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = isActive ? 1.6 : 1.2;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(cx - radius + 1, centerY);
        ctx.lineTo(cx + radius - 1, centerY);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, centerY, Math.max(1.8, radius * 0.34), 0, Math.PI * 2);
        ctx.fillStyle = isFainted ? "#64748b" : "#f8fafc";
        ctx.fill();
        ctx.stroke();
    });

    ctx.restore();
}

function drawHpBox(
    ctx: CanvasRenderingContext2D,
    renderer: Engine["renderer"],
    x: number,
    y: number,
    combatant: BattleCombatant,
    side: BattleSide,
    pokeballs?: CanvasPokeballState[]
): void {
    const boxW = 230;
    const boxH = 72;
    const ratio = Math.max(0, Math.min(1, combatant.currentHp / combatant.maxHp));
    const barColor = ratio > 0.5 ? "#22c55e" : ratio > 0.2 ? "#eab308" : "#ef4444";

    renderer.drawRect(x, y, boxW, boxH, "#0f172a", "#94a3b8", 2);
    renderer.drawText(
        `${combatant.name}  ${combatant.currentHp}/${combatant.maxHp}`,
        x + 10,
        y + 8,
        { color: "#f8fafc", font: "13px sans-serif" }
    );
    renderer.drawRect(x + 10, y + 28, boxW - 20, 12, "#1e293b");
    renderer.drawRect(x + 10, y + 28, (boxW - 20) * ratio, 12, barColor);

    if (pokeballs) {
        drawPartyPokeballsInBox(ctx, pokeballs, x + 15, y + 56, {
            side,
            radius: 5,
            gap: 14,
        });
    }
}

function isEarthquakeMove(moveName: string): boolean {
    const slug = (moveName || "")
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

function getScreenShakeOffset(activeMoveEffect: RenderedMoveEffect | null): Point2D {
    if (!activeMoveEffect || !isEarthquakeMove(activeMoveEffect.moveName)) {
        return { x: 0, y: 0 };
    }

    const duration = activeMoveEffect.duration > 0 ? activeMoveEffect.duration : 1;
    const t = Math.max(0, Math.min(1, activeMoveEffect.elapsed / duration));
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
    playerPokeballs?: CanvasPokeballState[],
    enemyPokeballs?: CanvasPokeballState[]
): void {
    const { renderer } = engine;
    const {
        width,
        height,
        phase,
        statusMessage,
        player,
        enemy,
        shake,
        attackTimer,
        activeMoveEffect,
    } = state;
    const { hudHeight, arenaHeight, playerPos, enemyPos } = getArenaLayout(width, height);

    const resolvedPlayerPokeballs = playerPokeballs ?? state.playerPokeballs;
    const resolvedEnemyPokeballs = enemyPokeballs ?? state.enemyPokeballs;

    const enemyShakeX = shake.enemy > 0 ? Math.sin(shake.enemy * 75) * 6 : 0;
    const playerShakeX = shake.player > 0 ? Math.sin(shake.player * 75) * 6 : 0;
    const playerLunge = getLungeOffset(attackTimer.player, 0.28, 1, -1);
    const enemyLunge = getLungeOffset(attackTimer.enemy, 0.28, -1, 1);
    const screenShake = getScreenShakeOffset(activeMoveEffect);

    ctx.save();
    ctx.translate(screenShake.x, screenShake.y);

    renderer.clear(width, height, "#1e293b");
    renderer.drawRect(0, 0, width, arenaHeight, "#334155");
    renderer.drawRect(0, arenaHeight, width, hudHeight, "#0f172a", "#475569", 2);

    const enemyImg = assets.getImage(`enemy_${state.activeEnemyIndex}`);
    const playerImg = assets.getImage(`player_${state.activePlayerIndex}`);

    if (enemyImg && enemy && enemy.currentHp > 0) {
        renderer.drawImage(enemyImg, {
            x: enemyPos.x + enemyShakeX + enemyLunge.x,
            y: enemyPos.y + enemyLunge.y,
            width: 116,
            height: 116,
            centered: true,
        });
    }

    if (playerImg && player && player.currentHp > 0) {
        renderer.drawImage(playerImg, {
            x: playerPos.x + playerShakeX + playerLunge.x,
            y: playerPos.y + playerLunge.y,
            width: 144,
            height: 144,
            centered: true,
        });
    }

    if (activeMoveEffect) {
        renderMoveEffect({
            ctx,
            from: activeMoveEffect.from,
            to: activeMoveEffect.to,
            moveName: activeMoveEffect.moveName,
            moveType: activeMoveEffect.moveType,
            moveCategory: activeMoveEffect.moveCategory,
            boostStat: activeMoveEffect.boostStat,
            progress:
                activeMoveEffect.duration > 0
                    ? activeMoveEffect.elapsed / activeMoveEffect.duration
                    : 1,
        });
    }

    if (enemy) {
        drawHpBox(ctx, renderer, 24, 24, enemy, "enemy", resolvedEnemyPokeballs);
    }
    if (player) {
        drawHpBox(
            ctx,
            renderer,
            width - 254,
            arenaHeight - 96,
            player,
            "player",
            resolvedPlayerPokeballs
        );
    }

    renderer.drawText(statusMessage, 20, arenaHeight + 22, {
        color: "#f8fafc",
        font: "15px sans-serif",
    });

    if (phase === "choosing") {
        renderer.drawText(
            `Golpe selecionado: ${state.selectedMoveName} (Enter para atacar ou clique num slot para trocar)`,
            20,
            arenaHeight + 54,
            { color: "#38bdf8", font: "16px sans-serif" }
        );
    } else if (phase === "switching") {
        renderer.drawText(
            "Selecione um Pokémon vivo nos seus 6 slots para continuar!",
            20,
            arenaHeight + 54,
            { color: "#fbbf24", font: "16px sans-serif" }
        );
    }

    renderDebugCrop(ctx, {
        enabled: true,
        sx: 245,
        sy: 808,
        sw: 24,
        sh: 24,
        scale: 3,
    });

    ctx.restore();
}