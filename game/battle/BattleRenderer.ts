import type { Engine } from "@/game/engine/core/Engine";
import type { AssetLoader } from "@/game/engine/graphics/AssetLoader";
import {
    renderDebugCrop,
    renderMoveEffect,
    type Point2D,
} from "./Moves/MoveEffects";
import {
    getEffectivenessBadge,
    getMoveEffectiveness,
    type BattleMove,
    type StatBoostTarget,
} from "./BattleRules";
import { getMoveCanvasTheme } from "./Moves/MoveStyles";
import type { BattleCombatant, CanvasPokeballState } from "../scenes/BattleScene";

export type BattleSide = "player" | "enemy";
export type RendererPhase =
    | "choosing"
    | "targeting"
    | "executing"
    | "switching"
    | "finished";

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

export interface BattleTargetOption {
    choice: string;
    name: string;
    side: BattleSide;
    partyIndex: number;
}

export interface BattleSwitchOption {
    partyIndex: number;
    name: string;
    hp: number;
    maxHp: number;
    fainted: boolean;
    active: boolean;
    disabled?: boolean;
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
    playerSecond?: BattleCombatant;
    enemySecond?: BattleCombatant;
    activePlayerSecondIndex?: number;
    activeEnemySecondIndex?: number;
    isDoubles?: boolean;
    targetOptions?: BattleTargetOption[];
    switchOptions?: BattleSwitchOption[];
    canCancelSwitch?: boolean;
    moves?: BattleMove[];
    selectedMoveIndex?: number;
    canvasControlsVisible?: boolean;
    moveTargetTypes?: string[];
    moveTargetTypesSecond?: string[];
    playerPokeballs?: CanvasPokeballState[];
    enemyPokeballs?: CanvasPokeballState[];
    shake: Record<BattleSide, [number, number]>;
    attackTimer: Record<BattleSide, [number, number]>;
    activeMoveEffect: RenderedMoveEffect | null;
    introTimer?: number;
    victoryElapsed?: number;
    winnerSide?: BattleSide | null;
}

export function getArenaLayout(width: number, height: number): ArenaLayout {
    const hudHeight = 140;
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

function getStatusBadgeStyle(status: unknown): {
    label: string;
    bg: string;
    fg: string;
    border: string;
} | null {
    if (status === "poison") {
        return {
            label: "PSN",
            bg: "#9333ea",
            fg: "#faf5ff",
            border: "#d8b4fe",
        };
    }
    if (status === "bad-poison") {
        return {
            label: "TOX",
            bg: "#7e22ce",
            fg: "#faf5ff",
            border: "#e9d5ff",
        };
    }
    if (status === "sleep") {
        return {
            label: "SLP",
            bg: "#475569",
            fg: "#fef3c7",
            border: "#cbd5e1",
        };
    }
    if (status === "burn") {
        return {
            label: "BRN",
            bg: "#c2410c",
            fg: "#fff7ed",
            border: "#fdba74",
        };
    }
    if (status === "paralysis") {
        return {
            label: "PAR",
            bg: "#a16207",
            fg: "#fefce8",
            border: "#fde047",
        };
    }
    if (status === "freeze") {
        return {
            label: "FRZ",
            bg: "#0369a1",
            fg: "#f0f9ff",
            border: "#7dd3fc",
        };
    }
    return null;
}

function drawStatusPill(
    ctx: CanvasRenderingContext2D,
    status: unknown,
    x: number,
    y: number
): number {
    const style = getStatusBadgeStyle(status);
    if (!style) return 0;

    ctx.save();
    ctx.font = "bold 9px sans-serif";
    const padX = 5;
    const h = 14;
    const w = Math.max(24, Math.ceil(ctx.measureText(style.label).width) + padX * 2);

    ctx.fillStyle = style.bg;
    ctx.strokeStyle = style.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = style.fg;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(style.label, x + w / 2, y + h / 2 + 0.5);
    ctx.restore();

    return w;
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
    const status = (combatant as BattleCombatant & { status?: string | null }).status;

    renderer.drawRect(x, y, boxW, boxH, "#0f172a", "#94a3b8", 2);

    const nameFont = "13px sans-serif";
    const hpFont = "12px sans-serif";
    const nameX = x + 10;
    const nameY = y + 8;

    renderer.drawText(combatant.name, nameX, nameY, {
        color: "#f8fafc",
        font: nameFont,
    });

    ctx.save();
    ctx.font = nameFont;
    const nameWidth = ctx.measureText(combatant.name).width;
    ctx.restore();

    const badgeWidth = drawStatusPill(ctx, status, nameX + nameWidth + 6, nameY + 1);
    const hpLabel = `${combatant.currentHp}/${combatant.maxHp}`;

    ctx.save();
    ctx.font = hpFont;
    const hpWidth = ctx.measureText(hpLabel).width;
    ctx.restore();

    const hpTextX =
        badgeWidth > 0
            ? Math.min(x + boxW - hpWidth - 8, nameX + nameWidth + 6 + badgeWidth + 6)
            : x + boxW - 10 - hpWidth;

    renderer.drawText(hpLabel, hpTextX, nameY, {
        color: "#e2e8f0",
        font: hpFont,
    });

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

export interface BattleCanvasRect {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface BattleCanvasControlLayout {
    moveRects: BattleCanvasRect[];
    switchRect: BattleCanvasRect | null;
    restartRect: BattleCanvasRect | null;
}

export interface BattleCanvasSwitchLayout {
    panelRect: BattleCanvasRect;
    optionRects: BattleCanvasRect[];
    cancelRect: BattleCanvasRect | null;
}

export function getBattleCanvasSwitchLayout(
    width: number,
    height: number,
    optionsLength: number,
    canCancelSwitch: boolean
): BattleCanvasSwitchLayout {
    const count = Math.min(6, Math.max(0, optionsLength));
    const cols = count <= 2 ? count : 2;
    const rows = Math.max(1, Math.ceil(count / cols));
    const gap = 10;
    const cardW = 210;
    const cardH = 54;
    const pad = 16;
    const headerH = 38;
    const footerH = canCancelSwitch ? 44 : 12;

    const panelW = Math.min(width - 32, cols * cardW + (cols - 1) * gap + pad * 2);
    const panelH = Math.min(height - 32, rows * cardH + (rows - 1) * gap + headerH + footerH + pad);
    const panelX = (width - panelW) / 2;
    const panelY = (height - panelH) / 2;

    const actualCardW = (panelW - pad * 2 - (cols - 1) * gap) / cols;
    const optionRects = Array.from({ length: count }, (_, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        return {
            x: panelX + pad + col * (actualCardW + gap),
            y: panelY + headerH + row * (cardH + gap),
            width: actualCardW,
            height: cardH,
        };
    });

    const cancelW = 110;
    const cancelH = 28;
    const cancelRect = canCancelSwitch
        ? {
              x: panelX + (panelW - cancelW) / 2,
              y: panelY + panelH - cancelH - 10,
              width: cancelW,
              height: cancelH,
          }
        : null;

    return {
        panelRect: { x: panelX, y: panelY, width: panelW, height: panelH },
        optionRects,
        cancelRect,
    };
}

export function getBattleCanvasControlLayout(
    width: number,
    height: number,
    movesLength: number,
    phase: RendererPhase
): BattleCanvasControlLayout {
    const { arenaHeight } = getArenaLayout(width, height);
    const switchWidth = 96;
    const moveAreaWidth = width - switchWidth - 32;
    const gap = 6;
    const moveCount = Math.min(4, Math.max(0, movesLength));
    const moveWidth = (moveAreaWidth - gap) / 2;
    const moveHeight = 50;

    const moveRects = Array.from({ length: moveCount }, (_, index) => {
        const column = index % 2;
        const row = Math.floor(index / 2);
        return {
            x: 16 + column * (moveWidth + gap),
            y: arenaHeight + 28 + row * (moveHeight + gap),
            width: moveWidth,
            height: moveHeight,
        };
    });

    const switchRect =
        phase === "choosing" || phase === "switching"
            ? {
                  x: width - switchWidth - 16,
                  y: arenaHeight + 28,
                  width: switchWidth,
                  height: moveHeight * 2 + gap,
              }
            : null;
    const restartRect =
        phase === "finished"
            ? {
                  x: width - switchWidth - 16,
                  y: arenaHeight + 28,
                  width: switchWidth,
                  height: moveHeight * 2 + gap,
              }
            : null;

    return { moveRects, switchRect, restartRect };
}

function truncateCanvasText(
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number
): string {
    if (ctx.measureText(text).width <= maxWidth) return text;
    let result = text;
    while (result.length > 1 && ctx.measureText(`${result}...`).width > maxWidth) {
        result = result.slice(0, -1);
    }
    return `${result}...`;
}

function wrapCanvasText(
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number,
    maxLines: number
): string[] {
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let line = "";

    for (let index = 0; index < words.length; index += 1) {
        const word = words[index];
        const candidate = line ? `${line} ${word}` : word;
        if (ctx.measureText(candidate).width <= maxWidth) {
            line = candidate;
            continue;
        }

        if (line) lines.push(line);
        line = word;
        if (lines.length === maxLines - 1) {
            lines.push(
                truncateCanvasText(
                    ctx,
                    [line, ...words.slice(index + 1)].join(" "),
                    maxWidth
                )
            );
            return lines;
        }
    }

    if (line) lines.push(line);
    return lines;
}

function drawCanvasSwitchModal(
    ctx: CanvasRenderingContext2D,
    renderer: Engine["renderer"],
    assets: AssetLoader,
    width: number,
    height: number,
    state: BattleRenderState
): void {
    const options = state.switchOptions ?? [];
    if (state.phase !== "switching" || options.length === 0) return;

    const canCancel = Boolean(state.canCancelSwitch);
    const layout = getBattleCanvasSwitchLayout(
        width,
        height,
        options.length,
        canCancel
    );

    ctx.save();
    ctx.fillStyle = "rgba(2, 6, 23, 0.72)";
    ctx.fillRect(0, 0, width, height);

    renderer.drawRect(
        layout.panelRect.x,
        layout.panelRect.y,
        layout.panelRect.width,
        layout.panelRect.height,
        "#0f172a",
        "#38bdf8",
        2
    );

    renderer.drawText(
        "Escolher Pokémon para trocar",
        layout.panelRect.x + 16,
        layout.panelRect.y + 12,
        { color: "#f8fafc", font: "bold 14px sans-serif" }
    );

    layout.optionRects.forEach((rect, index) => {
        const opt = options[index];
        if (!opt) return;
        const unavailable = opt.active || opt.fainted || Boolean(opt.disabled);

        ctx.save();
        if (unavailable) ctx.globalAlpha = 0.5;
        renderer.drawRect(
            rect.x,
            rect.y,
            rect.width,
            rect.height,
            unavailable ? "#1e293b" : "#172554",
            unavailable ? "#475569" : "#60a5fa",
            1.5
        );

        const sprite = assets.getImage(`player_${opt.partyIndex}`);
        if (sprite) {
            renderer.drawImage(sprite, {
                x: rect.x + 24,
                y: rect.y + rect.height / 2,
                width: 36,
                height: 36,
                centered: true,
            });
        }

        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillStyle = "#f8fafc";
        ctx.font = "bold 13px sans-serif";
        ctx.fillText(
            truncateCanvasText(ctx, opt.name, rect.width - 56),
            rect.x + 48,
            rect.y + 10
        );

        const statusText = opt.active
            ? "Em campo"
            : opt.fainted
              ? "Nocauteado"
              : `HP ${opt.hp}/${opt.maxHp}`;
        ctx.fillStyle = opt.fainted ? "#fca5a5" : "#cbd5e1";
        ctx.font = "11px sans-serif";
        ctx.fillText(
            truncateCanvasText(ctx, statusText, rect.width - 56),
            rect.x + 48,
            rect.y + 28
        );
        ctx.restore();
    });

    if (layout.cancelRect) {
        renderer.drawRect(
            layout.cancelRect.x,
            layout.cancelRect.y,
            layout.cancelRect.width,
            layout.cancelRect.height,
            "#1e293b",
            "#94a3b8",
            1.5
        );
        renderer.drawText(
            "Cancelar",
            layout.cancelRect.x + layout.cancelRect.width / 2,
            layout.cancelRect.y + layout.cancelRect.height / 2 - 6,
            { color: "#f8fafc", font: "bold 12px sans-serif", align: "center" }
        );
    }

    ctx.restore();
}

function drawCanvasControls(
    ctx: CanvasRenderingContext2D,
    renderer: Engine["renderer"],
    assets: AssetLoader,
    width: number,
    height: number,
    state: BattleRenderState
): void {
    const { arenaHeight } = getArenaLayout(width, height);
    const moves = state.moves ?? [];
    const selectedMoveIndex = state.selectedMoveIndex ?? 0;
    const phase = state.phase;
    const layout = getBattleCanvasControlLayout(width, height, moves.length, phase);

    renderer.drawText(
        truncateCanvasText(ctx, state.statusMessage, width - 32),
        16,
        arenaHeight + 8,
        { color: "#f8fafc", font: "18px sans-serif" }
    );

    if (phase === "targeting" && state.targetOptions?.length) {
        state.targetOptions.forEach((target, index) => {
            const rect = layout.moveRects[index];
            if (!rect) return;

            const selected = index === selectedMoveIndex;
            renderer.drawRect(
                rect.x,
                rect.y,
                rect.width,
                rect.height,
                selected ? "#713f12" : "#0f172a",
                selected ? "#fbbf24" : "#64748b",
                selected ? 2 : 1
            );

            const targetImage = assets.getImage(`${target.side}_${target.partyIndex}`);
            if (targetImage) {
                renderer.drawImage(targetImage, {
                    x: rect.x + 30,
                    y: rect.y + rect.height / 2,
                    width: 42,
                    height: 42,
                    centered: true,
                });
            }

            ctx.save();
            ctx.textAlign = "left";
            ctx.textBaseline = "top";
            ctx.fillStyle = target.side === "player" ? "#7dd3fc" : "#fda4af";
            ctx.font = "bold 10px sans-serif";
            ctx.fillText(
                target.side === "player" ? "ALIADO" : "OPONENTE",
                rect.x + 58,
                rect.y + 8
            );
            ctx.fillStyle = "#f8fafc";
            ctx.font = "bold 14px sans-serif";
            ctx.fillText(
                truncateCanvasText(ctx, target.name, rect.width - 70),
                rect.x + 58,
                rect.y + 24
            );
            ctx.restore();
        });
    } else if (phase === "choosing" && moves.length > 0) {
        layout.moveRects.forEach((rect, index) => {
            const move = moves[index];
            if (!move) return;
            const selected = index === selectedMoveIndex;
            const theme = getMoveCanvasTheme(move.type);
            ctx.save();
            if (move.disabled) ctx.globalAlpha = 0.4;
            renderer.drawRect(
                rect.x,
                rect.y,
                rect.width,
                rect.height,
                selected ? theme.selectedBackground : theme.background,
                theme.border,
                selected ? 2 : 1
            );

            ctx.fillStyle = "#f8fafc";
            ctx.font = "bold 14px sans-serif";
            ctx.textBaseline = "top";
            ctx.fillText(
                truncateCanvasText(ctx, move.name, rect.width - 80),
                rect.x + 8,
                rect.y + 4
            );

            ctx.fillStyle = "#e2e8f0";
            ctx.font = "bold 12px sans-serif";
            ctx.textAlign = "right";
            ctx.fillText(
                move.category === "status" ? "STATUS" : `PWR ${move.power}`,
                rect.x + rect.width - 8,
                rect.y + 4
            );

            ctx.textAlign = "left";
            ctx.font = "bold 10px sans-serif";
            const typeLabel = move.type.toUpperCase();
            const typeBadgeWidth = ctx.measureText(typeLabel).width + 10;
            ctx.fillStyle = theme.badgeBackground;
            ctx.fillRect(rect.x + 8, rect.y + 18, typeBadgeWidth, 14);
            ctx.strokeStyle = theme.border;
            ctx.lineWidth = 0.8;
            ctx.strokeRect(rect.x + 8, rect.y + 18, typeBadgeWidth, 14);
            ctx.fillStyle = theme.badgeColor;
            ctx.textBaseline = "middle";
            ctx.fillText(typeLabel, rect.x + 13, rect.y + 25);

            const primaryTargetTypes = state.moveTargetTypes ?? state.enemy?.types ?? [];
            const secondaryTargetTypes =
                state.moveTargetTypesSecond ?? state.enemySecond?.types;
            const hasDifferentDoubleTargets =
                secondaryTargetTypes &&
                primaryTargetTypes.join(",") !== secondaryTargetTypes.join(",");
            const effectiveness =
                move.category === "status" || hasDifferentDoubleTargets
                    ? null
                    : getEffectivenessBadge(
                          getMoveEffectiveness(move.type, primaryTargetTypes)
                      );
            if (effectiveness) {
                const badgeText = effectiveness.label;
                const badgeWidth = Math.min(
                    rect.width - typeBadgeWidth - 24,
                    ctx.measureText(badgeText).width + 10
                );
                const badgeX = rect.x + typeBadgeWidth + 14;
                ctx.fillStyle =
                    badgeText.startsWith("SUPER")
                        ? "#166534"
                        : badgeText.startsWith("SEM")
                          ? "#475569"
                          : "#854d0e";
                ctx.fillRect(badgeX, rect.y + 18, badgeWidth, 14);
                ctx.strokeStyle =
                    badgeText.startsWith("SUPER")
                        ? "#4ade80"
                        : badgeText.startsWith("SEM")
                          ? "#94a3b8"
                          : "#fbbf24";
                ctx.strokeRect(badgeX, rect.y + 18, badgeWidth, 14);
                ctx.fillStyle = "#f8fafc";
                ctx.font = "bold 8px sans-serif";
                ctx.fillText(
                    truncateCanvasText(ctx, badgeText, badgeWidth - 6),
                    badgeX + 3,
                    rect.y + 25
                );
            }

            ctx.fillStyle = "#cbd5e1";
            ctx.textAlign = "left";
            ctx.textBaseline = "top";
            ctx.font = "10px sans-serif";
            const description = move.description || "Golpe sem descrição disponível.";
            wrapCanvasText(ctx, description, rect.width - 20, 1).forEach(
                (line, lineIndex) => {
                    ctx.fillText(
                        line,
                        rect.x + 10,
                        rect.y + 36 + lineIndex * 10
                    );
                }
            );

            ctx.restore();
        });
    } else if (phase === "switching") {
        renderer.drawText(
            "Escolha um Pokémon vivo no botão Trocar.",
            16,
            arenaHeight + 78,
            { color: "#fbbf24", font: "16px sans-serif" }
        );
    } else if (phase === "executing") {
        renderer.drawText(
            "Batalha em andamento...",
            16,
            arenaHeight + 78,
            { color: "#94a3b8", font: "16px sans-serif" }
        );
    }

    if (layout.switchRect) {
        const rect = layout.switchRect;
        renderer.drawRect(
            rect.x,
            rect.y,
            rect.width,
            rect.height,
            phase === "switching" ? "#78350f" : "#0c4a6e",
            phase === "switching" ? "#fbbf24" : "#38bdf8",
            2
        );
        if (phase === "switching") {
            renderer.drawText("ESCOLHER", rect.x + rect.width / 2, rect.y + 22, {
                color: "#fef3c7",
                font: "bold 14px sans-serif",
                align: "center",
            });
            renderer.drawText("TROCA", rect.x + rect.width / 2, rect.y + 38, {
                color: "#fef3c7",
                font: "bold 14px sans-serif",
                align: "center",
            });
        } else {
            renderer.drawText("TROCAR", rect.x + rect.width / 2, rect.y + rect.height / 2 - 7, {
                color: "#e0f2fe",
                font: "bold 16px sans-serif",
                align: "center",
            });
        }
    }

    if (layout.restartRect) {
        const rect = layout.restartRect;
        renderer.drawRect(
            rect.x,
            rect.y,
            rect.width,
            rect.height,
            "#14532d",
            "#4ade80",
            2
        );
        renderer.drawText("JOGAR", rect.x + rect.width / 2, rect.y + rect.height / 2 - 12, {
            color: "#dcfce7",
            font: "bold 14px sans-serif",
            align: "center",
        });
        renderer.drawText("NOVAMENTE", rect.x + rect.width / 2, rect.y + rect.height / 2 + 4, {
            color: "#dcfce7",
            font: "bold 12px sans-serif",
            align: "center",
        });
    }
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
        player,
        enemy,
        playerSecond,
        enemySecond,
        shake,
        attackTimer,
        activeMoveEffect,
    } = state;
    const isDoubles = state.isDoubles ?? Boolean(state.playerSecond || state.enemySecond);
    const { hudHeight, arenaHeight, playerPos, enemyPos } = getArenaLayout(width, height);

    const resolvedPlayerPokeballs = playerPokeballs ?? state.playerPokeballs;
    const resolvedEnemyPokeballs = enemyPokeballs ?? state.enemyPokeballs;

    const enemyShakeX = shake.enemy[0] > 0 ? Math.sin(shake.enemy[0] * 75) * 6 : 0;
    const enemySecondShakeX =
        shake.enemy[1] > 0 ? Math.sin(shake.enemy[1] * 75) * 6 : 0;
    const playerShakeX = shake.player[0] > 0 ? Math.sin(shake.player[0] * 75) * 6 : 0;
    const playerSecondShakeX =
        shake.player[1] > 0 ? Math.sin(shake.player[1] * 75) * 6 : 0;
    const playerLunge = getLungeOffset(attackTimer.player[0], 0.28, 1, -1);
    const playerSecondLunge = getLungeOffset(attackTimer.player[1], 0.28, 1, -1);
    const enemyLunge = getLungeOffset(attackTimer.enemy[0], 0.28, -1, 1);
    const enemySecondLunge = getLungeOffset(attackTimer.enemy[1], 0.28, -1, 1);
    const screenShake = getScreenShakeOffset(activeMoveEffect);

    ctx.save();
    ctx.translate(screenShake.x, screenShake.y);

    renderer.clear(width, height, "#1e293b");
    renderer.drawRect(0, 0, width, arenaHeight, "#334155");
    renderer.drawRect(0, arenaHeight, width, hudHeight, "#0f172a", "#475569", 2);

    const enemyImg = assets.getImage(`enemy_${state.activeEnemyIndex}`);
    const playerImg = assets.getImage(`player_${state.activePlayerIndex}`);
    const enemySecondImg =
        state.activeEnemySecondIndex === undefined
            ? undefined
            : assets.getImage(`enemy_${state.activeEnemySecondIndex}`);
    const playerSecondImg =
        state.activePlayerSecondIndex === undefined
            ? undefined
            : assets.getImage(`player_${state.activePlayerSecondIndex}`);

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

    if (enemySecondImg && enemySecond && enemySecond.currentHp > 0) {
        renderer.drawImage(enemySecondImg, {
            x: width * 0.62 + enemySecondShakeX + enemySecondLunge.x,
            y: enemyPos.y + 42 + enemySecondLunge.y,
            width: 96,
            height: 96,
            centered: true,
        });
    }

    if (playerSecondImg && playerSecond && playerSecond.currentHp > 0) {
        renderer.drawImage(playerSecondImg, {
            x: width * 0.39 + playerSecondShakeX + playerSecondLunge.x,
            y: playerPos.y - 20 + playerSecondLunge.y,
            width: 118,
            height: 118,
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
        drawHpBox(
            ctx,
            renderer,
            24,
            24,
            enemy,
            "enemy",
            playerSecond ? undefined : resolvedEnemyPokeballs
        );
    }
    if (enemySecond) {
        drawHpBox(
            ctx,
            renderer,
            24,
            isDoubles ? 104 : 24,
            enemySecond,
            "enemy"
        );
    }
    if (player) {
        drawHpBox(
            ctx,
            renderer,
            width - 254,
            isDoubles ? arenaHeight - 72 : arenaHeight - 96,
            player,
            "player",
            playerSecond ? undefined : resolvedPlayerPokeballs
        );
    }
    if (playerSecond) {
        drawHpBox(
            ctx,
            renderer,
            width - 254,
            arenaHeight - 144,
            playerSecond,
            "player"
        );
    }

    if (state.canvasControlsVisible !== false) {
        drawCanvasControls(ctx, renderer, assets, width, height, state);
    }

    if (state.phase === "switching") {
        drawCanvasSwitchModal(ctx, renderer, assets, width, height, state);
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