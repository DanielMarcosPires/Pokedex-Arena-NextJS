import { StatBoostTarget } from "../../BattleRules";
import { drawSprite, type SpriteFrame } from "./SpriteSheetCache";

export type { SpriteFrame };

export interface Point2D {
    x: number;
    y: number;
}

export interface ElementalPunchConfig {
    punchFrame: SpriteFrame;
    explosionFrames: SpriteFrame[];
}

export interface MoveEffectParams {
    ctx: CanvasRenderingContext2D;
    from: Point2D;
    to: Point2D;
    moveName: string;
    moveType: string;
    moveCategory: "physical" | "special" | "status";
    boostStat: StatBoostTarget;
    statusTarget: "self" | "enemy";
    progress: number; // 0 -> 1
}

export interface DebugCropConfig {
    enabled: boolean;
    sx: number;
    sy: number;
    sw: number;
    sh: number;
    scale: number;
}

const PUNCH_SPRITE: SpriteFrame = { sx: 245, sy: 808, sw: 24, sh: 24 };

export const ELEMENTAL_PUNCH_MOVES: Record<string, ElementalPunchConfig> = {
    "fire-punch": {
        punchFrame: PUNCH_SPRITE,
        explosionFrames: [{ sx: 121, sy: 203, sw: 23, sh: 31 }],
    },
    "thunder-punch": {
        punchFrame: PUNCH_SPRITE,
        explosionFrames: [{ sx: 121, sy: 203, sw: 23, sh: 31 }],
    },
    "ice-punch": {
        punchFrame: PUNCH_SPRITE,
        explosionFrames: [{ sx: 121, sy: 203, sw: 23, sh: 31 }],
    },
};

export const TYPE_GLOW: Record<string, string> = {
    fire: "#ff6d00",
    water: "#0284c7",
    electric: "#eab308",
    grass: "#16a34a",
    ice: "#22d3ee",
    fighting: "#dc2626",
    flying: "#7dd3fc",
    steel: "#94a3b8",
    ground: "#d97706",
    rock: "#a8a29e",
    bug: "#84cc16",
    poison: "#a855f7",
    psychic: "#ec4899",
    ghost: "#6366f1",
    dragon: "#4f46e5",
    dark: "#475569",
    fairy: "#f472b6",
    normal: "#cbd5e1",
};

export const STAT_BOOST_COLORS: Record<StatBoostTarget, string> = {
    attack: "#f97316",
    defense: "#38bdf8",
    specialAttack: "#c084fc",
    specialDefense: "#34d399",
    speed: "#facc15",
};

export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const normalizeSlug = (name: string): string =>
    (name || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

export function getTypeGlowColor(moveType: string): string {
    return TYPE_GLOW[(moveType || "normal").toLowerCase()] ?? TYPE_GLOW.normal!;
}

export function drawCircle(
    ctx: CanvasRenderingContext2D,
    center: Point2D,
    radius: number,
    color: string,
    alpha: number
): void {
    ctx.save();
    ctx.globalAlpha = clamp01(alpha);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(center.x, center.y, Math.max(0.5, radius), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

export function drawSlashLine(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    angleRad: number,
    length: number,
    lineWidth: number,
    color: string,
    alpha: number
): void {
    const dx = Math.cos(angleRad) * (length * 0.5);
    const dy = Math.sin(angleRad) * (length * 0.5);

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";
    ctx.globalAlpha = clamp01(alpha);
    ctx.beginPath();
    ctx.moveTo(cx - dx, cy - dy);
    ctx.lineTo(cx + dx, cy + dy);
    ctx.stroke();
    ctx.restore();
}

export function drawScaledSprite(
    ctx: CanvasRenderingContext2D,
    sheet: HTMLImageElement,
    frame: SpriteFrame,
    center: Point2D,
    scale: number,
    alpha: number
): void {
    const dw = frame.sw * scale;
    const dh = frame.sh * scale;
    drawSprite(ctx, sheet, frame, center.x, center.y, dw, dh, 0, alpha);
}