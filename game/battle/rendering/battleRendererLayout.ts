import type { Point2D } from "../animations/moves/MoveEffects";
import type { BattleSide, RendererPhase } from "./BattleRenderer";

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
    disabled: boolean;
}

export interface ArenaLayout {
    hudHeight: number;
    arenaHeight: number;
    playerPos: Point2D;
    enemyPos: Point2D;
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

export function getArenaLayout(width: number, height: number): ArenaLayout {
    const hudHeight = 140;
    const arenaHeight = Math.max(0, height - hudHeight);
    return {
        hudHeight,
        arenaHeight,
        playerPos: { x: 150, y: arenaHeight - 72 },
        enemyPos: { x: width - 165, y: 126 },
    };
}

export function getBattleCanvasSwitchLayout(
    width: number,
    height: number,
    optionsLength: number,
    canCancelSwitch: boolean
): BattleCanvasSwitchLayout {
    const count = Math.min(6, Math.max(0, optionsLength));
    const cols = count <= 2 ? count : 2;
    const rows = Math.max(1, Math.ceil(count / Math.max(1, cols)));
    const gap = 10;
    const cardW = 210;
    const cardH = 54;
    const pad = 16;
    const headerH = 38;
    const footerH = canCancelSwitch ? 44 : 12;

    const panelW = Math.min(
        width - 32,
        Math.max(0, cols) * cardW + Math.max(0, cols - 1) * gap + pad * 2
    );
    const panelH = Math.min(
        height - 32,
        rows * cardH + (rows - 1) * gap + headerH + footerH + pad
    );
    const panelX = (width - panelW) / 2;
    const panelY = (height - panelH) / 2;

    const actualCardW =
        cols > 0 ? (panelW - pad * 2 - (cols - 1) * gap) / cols : panelW - pad * 2;

    const optionRects = Array.from({ length: count }, (_, idx) => {
        const col = cols > 0 ? idx % cols : 0;
        const row = cols > 0 ? Math.floor(idx / cols) : idx;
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
    const moveAreaWidth = Math.max(0, width - switchWidth - 32);
    const gap = 6;
    const moveCount = Math.min(4, Math.max(0, movesLength));
    const moveWidth = moveAreaWidth > 0 ? (moveAreaWidth - gap) / 2 : 0;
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

    const actionRect = {
        x: width - switchWidth - 16,
        y: arenaHeight + 28,
        width: switchWidth,
        height: moveHeight * 2 + gap,
    };

    const switchRect =
        phase === "choosing" || phase === "switching" ? actionRect : null;
    const restartRect = phase === "finished" ? actionRect : null;

    return { moveRects, switchRect, restartRect };
}

export function truncateCanvasText(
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

export function wrapCanvasText(
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number,
    maxLines: number
): string[] {
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let line = "";

    for (let index = 0; index < words.length; index += 1) {
        const word = words[index] ?? "";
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

export function drawTurnIndicator(
    ctx: CanvasRenderingContext2D,
    width: number,
    currentTurn: number
): void {
    if (currentTurn <= 0) return;

    const boxWidth = 100;
    const boxHeight = 32;

    const x = (width - boxWidth) / 2;
    const y = 12;

    ctx.save();

    // Fundo da caixa.
    ctx.fillStyle = "#0f172a";
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    ctx.roundRect(x, y, boxWidth, boxHeight, 6);
    ctx.fill();
    ctx.stroke();

    // Texto do turno.
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 14px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillText(
        `Turno ${currentTurn}`,
        x + boxWidth / 2,
        y + boxHeight / 2
    );

    ctx.restore();
}