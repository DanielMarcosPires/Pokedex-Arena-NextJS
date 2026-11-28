import { StatBoostTarget } from "../BattleRules";
import {
    drawSprite,
    ensureSpriteSheet,
    getCleanFrameCanvas,
    type SpriteFrame,
} from "./SpriteSheetCache";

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
    moveCategory?: "physical" | "special" | "status";
    boostStat?: StatBoostTarget;
    progress: number; // 0 -> 1
}

export interface DebugCropConfig {
    enabled: boolean;
    sx: number;
    sy: number;
    sw: number;
    sh: number;
    scale?: number;
}

const PUNCH_SPRITE: SpriteFrame = { sx: 245, sy: 808, sw: 24, sh: 24 };

const ELEMENTAL_PUNCH_MOVES: Record<string, ElementalPunchConfig> = {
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

const TYPE_GLOW: Record<string, string> = {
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

const STAT_BOOST_COLORS: Record<StatBoostTarget, string> = {
    attack: "#f97316",
    defense: "#38bdf8",
    specialAttack: "#c084fc",
    specialDefense: "#34d399",
    speed: "#facc15",
};

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

const normalizeSlug = (name: string): string =>
    (name || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

function drawCircle(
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
    ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawProtectBarrier(
    ctx: CanvasRenderingContext2D,
    center: Point2D,
    isDetect: boolean,
    t: number
): void {
    const alpha = Math.sin(t * Math.PI);
    const primaryColor = isDetect ? "#10b981" : "#38bdf8";
    const secondaryColor = isDetect ? "#a7f3d0" : "#bae6fd";
    const radius = 34 + Math.sin(t * Math.PI * 2) * 3;

    ctx.save();
    ctx.globalAlpha = clamp01(alpha * 0.35);
    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = clamp01(alpha * 0.9);
    ctx.strokeStyle = primaryColor;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = secondaryColor;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(center.x, center.y, radius - 6, -Math.PI * 0.75, Math.PI * 0.25);
    ctx.stroke();

    ctx.restore();
}

function drawStatBoostEnergy(
    ctx: CanvasRenderingContext2D,
    center: Point2D,
    stat: StatBoostTarget,
    t: number
): void {
    const color = STAT_BOOST_COLORS[stat] ?? "#38bdf8";
    const alpha = Math.sin(t * Math.PI);

    ctx.save();
    ctx.globalAlpha = clamp01(alpha * 0.85);

    const radius = 26 + t * 22;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
    ctx.stroke();

    const particles = 8;
    for (let i = 0; i < particles; i++) {
        const angle = (i / particles) * Math.PI * 2 + t * 2.2;
        const spreadX = Math.cos(angle) * 28;
        const riseY = 24 - t * 52 - (i % 3) * 6;

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(center.x + spreadX, center.y + riseY, 4, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.restore();
}

function drawStatusPulse(
    ctx: CanvasRenderingContext2D,
    center: Point2D,
    color: string,
    t: number
): void {
    const alpha = Math.sin(t * Math.PI) * 0.8;
    ctx.save();
    ctx.globalAlpha = clamp01(alpha);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;

    for (let ring = 0; ring < 2; ring++) {
        const ringT = clamp01(t * 1.2 - ring * 0.25);
        const radius = 14 + ringT * 34;
        ctx.beginPath();
        ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
        ctx.stroke();
    }

    ctx.restore();
}

function drawSpecialProjectile(
    ctx: CanvasRenderingContext2D,
    from: Point2D,
    to: Point2D,
    color: string,
    slug: string,
    moveType: string,
    t: number
): void {
    const normType = (moveType || "").toLowerCase();
    const travel = clamp01(t / 0.72);
    const pos: Point2D = {
        x: lerp(from.x, to.x, travel),
        y: lerp(from.y, to.y, travel),
    };

    ctx.save();

    if (slug.includes("thunder") || slug.includes("bolt") || normType === "electric") {
        // Raio em zigue-zague + ramificação elétrica
        const segments = 7;
        ctx.strokeStyle = color;
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        ctx.globalAlpha = clamp01((1 - t * 0.55) * 0.95);
        ctx.beginPath();
        for (let i = 0; i <= segments; i++) {
            const p = i / segments;
            const bx = lerp(from.x, to.x, p);
            const by = lerp(from.y, to.y, p);
            const jitter = i === 0 || i === segments ? 0 : Math.sin(t * 50 + i * 2.9) * 16;
            if (i === 0) ctx.moveTo(bx, by - jitter);
            else ctx.lineTo(bx, by - jitter);
        }
        ctx.stroke();

        // Ramificação secundária perto do alvo
        const branchStart = {
            x: lerp(from.x, to.x, 0.55),
            y: lerp(from.y, to.y, 0.55),
        };
        ctx.lineWidth = 2;
        ctx.globalAlpha = clamp01((1 - t * 0.7) * 0.75);
        ctx.beginPath();
        ctx.moveTo(branchStart.x, branchStart.y);
        ctx.lineTo(to.x + 14, to.y - 16);
        ctx.stroke();
    } else if (
        slug.includes("water") ||
        slug.includes("hydro") ||
        slug.includes("surf") ||
        normType === "water"
    ) {
        // Jato de água pressurizado com gotas ao redor
        const tailP = Math.max(0, travel - 0.36);
        const trailStart: Point2D = {
            x: lerp(from.x, to.x, tailP),
            y: lerp(from.y, to.y, tailP),
        };
        ctx.strokeStyle = color;
        ctx.lineWidth = 11;
        ctx.lineCap = "round";
        ctx.globalAlpha = clamp01((1 - t * 0.45) * 0.8);
        ctx.beginPath();
        ctx.moveTo(trailStart.x, trailStart.y);
        ctx.lineTo(pos.x, pos.y);
        ctx.stroke();

        for (let i = 0; i < 4; i++) {
            const dropP = clamp01(travel - i * 0.08);
            const dropPos = {
                x: lerp(from.x, to.x, dropP) + Math.sin(t * 25 + i * 2) * 12,
                y: lerp(from.y, to.y, dropP) + Math.cos(t * 25 + i * 2) * 12,
            };
            drawCircle(ctx, dropPos, 4.5, "#7dd3fc", (1 - t * 0.5) * 0.85);
        }
    } else if (
        slug.includes("flame") ||
        slug.includes("ember") ||
        slug.includes("fire") ||
        normType === "fire"
    ) {
        // Rajada / brasas de fogo com chamas múltiplas
        const isStream = slug.includes("flame") || slug.includes("blast");
        const count = isStream ? 6 : 4;

        for (let i = 0; i < count; i++) {
            const offsetT = clamp01(travel - i * (isStream ? 0.06 : 0.1));
            const flamePos = {
                x: lerp(from.x, to.x, offsetT) + Math.sin(t * 30 + i * 1.7) * 9,
                y: lerp(from.y, to.y, offsetT) + Math.cos(t * 28 + i * 2.1) * 9,
            };
            const radius = (isStream ? 15 : 11) - i * 1.2 + Math.sin(t * Math.PI * 4 + i) * 3;
            drawCircle(ctx, flamePos, Math.max(4, radius), color, (1 - t * 0.5) * 0.8);
            drawCircle(ctx, flamePos, Math.max(2, radius * 0.45), "#fde047", (1 - t * 0.5) * 0.9);
        }
    } else {
        // Projétil especial genérico com anel orbital
        const haloRadius = 18 + Math.sin(t * Math.PI * 3) * 4;
        ctx.globalAlpha = clamp01((1 - t * 0.55) * 0.45);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, haloRadius, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = clamp01((1 - t * 0.4) * 0.85);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y, 22, 8, t * Math.PI * 3, 0, Math.PI * 2);
        ctx.stroke();
    }

    // Núcleo brilhante
    ctx.globalAlpha = clamp01(1 - t * 0.45);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 7, 0, Math.PI * 2);
    ctx.fill();

    // Explosão radial no alvo na reta final
    if (t > 0.65) {
        const burstT = (t - 0.65) / 0.35;
        ctx.globalAlpha = clamp01((1 - burstT) * 0.85);
        ctx.strokeStyle = color;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(to.x, to.y, 12 + burstT * 30, 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalAlpha = clamp01((1 - burstT) * 0.35);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(to.x, to.y, 10 + burstT * 22, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.restore();
}

function drawEarthquakeFieldEffect(
    ctx: CanvasRenderingContext2D,
    from: Point2D,
    to: Point2D,
    color: string,
    t: number
): void {
    const intensity = Math.sin(t * Math.PI);
    const tremorX = Math.sin(t * 95) * 9 * intensity;
    const tremorY = Math.cos(t * 80) * 5 * intensity;
    const center: Point2D = {
        x: (from.x + to.x) * 0.5,
        y: (from.y + to.y) * 0.5,
    };

    ctx.save();
    ctx.translate(tremorX, tremorY);

    for (let ring = 0; ring < 3; ring++) {
        const ringT = clamp01(t * 1.15 - ring * 0.18);
        const rx = 36 + ringT * 150;
        const ry = 14 + ringT * 52;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1.5, 4 - ring);
        ctx.globalAlpha = clamp01((1 - ringT) * 0.65 * intensity + 0.15);
        ctx.beginPath();
        ctx.ellipse(center.x, center.y + 16, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
    }

    const cracks = [
        [
            { x: center.x - 110, y: center.y + 24 },
            { x: center.x - 45, y: center.y + 6 },
            { x: center.x + 15, y: center.y + 22 },
            { x: center.x + 115, y: center.y + 4 },
        ],
        [
            { x: center.x - 80, y: center.y - 8 },
            { x: center.x - 12, y: center.y + 12 },
            { x: center.x + 65, y: center.y - 4 },
        ],
    ];

    ctx.strokeStyle = "#451a03";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.globalAlpha = clamp01(intensity * 0.9);

    for (const path of cracks) {
        ctx.beginPath();
        path.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();
    }

    for (let i = 0; i < 8; i++) {
        const p = i / 8 + t * 0.4;
        const px = lerp(from.x - 30, to.x + 30, p % 1);
        const lift = Math.sin(t * Math.PI * 3 + i * 1.9) * 18;
        const py = center.y + 14 - Math.abs(lift);
        drawCircle(ctx, { x: px, y: py }, 3.5, "#a8a29e", intensity * 0.85);
    }

    ctx.restore();
}

function drawSlashLine(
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

function drawPhysicalImpact(
    ctx: CanvasRenderingContext2D,
    from: Point2D,
    to: Point2D,
    color: string,
    slug: string,
    t: number
): void {
    const rush = clamp01(t / 0.55);
    const impactCenter: Point2D = {
        x: lerp(from.x, to.x, rush),
        y: lerp(from.y, to.y, rush),
    };

    ctx.save();

    if (slug.includes("scratch")) {
        const alpha = Math.sin(t * Math.PI) * 0.95;
        for (let i = -1; i <= 1; i++) {
            const perpX = -Math.sin(-0.65) * (i * 9);
            const perpY = Math.cos(-0.65) * (i * 9);
            drawSlashLine(ctx, to.x + perpX, to.y + perpY, -0.65, 34, 3, color, alpha);
        }
    } else if (slug.includes("cut")) {
        const alpha = Math.sin(t * Math.PI) * 0.95;
        drawSlashLine(ctx, to.x, to.y, -0.7, 46, 4, color, alpha);
        if (t > 0.2) {
            const secondAlpha = Math.sin(clamp01((t - 0.2) / 0.8) * Math.PI) * 0.9;
            drawSlashLine(ctx, to.x, to.y, 0.7, 42, 3.5, "#ffffff", secondAlpha);
        }
    } else if (slug.includes("razor")) {
        const alpha = Math.sin(t * Math.PI) * 0.9;
        for (let i = -1; i <= 1; i++) {
            const shiftY = i * 12;
            const shiftX = -i * 6;
            drawSlashLine(
                ctx,
                to.x + shiftX,
                to.y + shiftY,
                -0.45 + i * 0.12,
                56,
                3.5,
                color,
                alpha
            );
        }
    } else if (slug.includes("vine") || slug.includes("whip")) {
        const whipAlpha = Math.sin(t * Math.PI) * 0.92;
        const tipT = clamp01(t * 1.25);
        const tipX = lerp(from.x, to.x, tipT);
        const tipY = lerp(from.y, to.y, tipT);
        const ctrlX = lerp(from.x, tipX, 0.5);
        const ctrlY = lerp(from.y, tipY, 0.5) - Math.sin(t * Math.PI * 2) * 32;

        ctx.strokeStyle = color;
        ctx.lineWidth = 5;
        ctx.lineCap = "round";
        ctx.globalAlpha = clamp01(whipAlpha);
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
        ctx.stroke();
    } else if (slug.includes("tail")) {
        const sweepAlpha = Math.sin(t * Math.PI) * 0.95;
        const ctrlX = lerp(from.x, to.x, 0.6);
        const ctrlY = lerp(from.y, to.y, 0.6) - 24 * Math.sin(t * Math.PI);

        ctx.strokeStyle = color;
        ctx.lineWidth = 8;
        ctx.lineCap = "round";
        ctx.globalAlpha = clamp01(sweepAlpha);
        ctx.beginPath();
        ctx.moveTo(lerp(from.x, to.x, 0.25), lerp(from.y, to.y, 0.25));
        ctx.quadraticCurveTo(ctrlX, ctrlY, to.x, to.y);
        ctx.stroke();

        if (t > 0.45) {
            const hitT = (t - 0.45) / 0.55;
            ctx.strokeStyle = "#f8fafc";
            ctx.lineWidth = 2.5;
            ctx.globalAlpha = clamp01((1 - hitT) * 0.85);
            ctx.beginPath();
            ctx.arc(to.x, to.y, 8 + hitT * 24, 0, Math.PI * 2);
            ctx.stroke();
        }
    } else if (slug.includes("quick")) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        ctx.globalAlpha = clamp01(Math.sin(t * Math.PI) * 0.9);
        ctx.beginPath();
        ctx.moveTo(
            lerp(from.x, to.x, Math.max(0, rush - 0.45)),
            lerp(from.y, to.y, Math.max(0, rush - 0.45))
        );
        ctx.lineTo(impactCenter.x, impactCenter.y);
        ctx.stroke();
    } else if (slug.includes("bind")) {
        const alpha = Math.sin(t * Math.PI) * 0.85;
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.globalAlpha = clamp01(alpha);
        for (let ring = 0; ring < 2; ring++) {
            const radius = 26 - ring * 7 - t * 6;
            ctx.beginPath();
            ctx.ellipse(
                to.x,
                to.y,
                Math.max(8, radius),
                Math.max(6, radius * 0.65),
                ring * 0.5,
                0,
                Math.PI * 2
            );
            ctx.stroke();
        }
    } else {
        const isHeavy = slug.includes("slam");
        drawCircle(ctx, impactCenter, isHeavy ? 14 : 10, color, (1 - t * 0.6) * 0.75);

        if (t > 0.35) {
            const shockT = (t - 0.35) / 0.65;
            ctx.strokeStyle = color;
            ctx.lineWidth = isHeavy ? 4 : 3;
            ctx.globalAlpha = clamp01((1 - shockT) * 0.85);
            ctx.beginPath();
            ctx.arc(
                to.x,
                to.y,
                (isHeavy ? 14 : 10) + shockT * (isHeavy ? 34 : 24),
                0,
                Math.PI * 2
            );
            ctx.stroke();
        }
    }

    ctx.restore();
}

function drawScaledSprite(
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

function drawElementalPunch(
    ctx: CanvasRenderingContext2D,
    sheet: HTMLImageElement | null,
    config: ElementalPunchConfig,
    to: Point2D,
    moveType: string,
    t: number
): void {
    const glow = TYPE_GLOW[(moveType || "normal").toLowerCase()] ?? TYPE_GLOW.normal;

    if (sheet && config.explosionFrames.length > 0) {
        const idx = Math.min(
            config.explosionFrames.length - 1,
            Math.floor(t * config.explosionFrames.length)
        );
        drawScaledSprite(
            ctx,
            sheet,
            config.explosionFrames[idx],
            to,
            2.2 + Math.sin(t * Math.PI) * 0.9,
            1 - t * 0.35
        );
    } else {
        drawCircle(ctx, to, 14 + Math.sin(t * Math.PI) * 26, glow, (1 - t) * 0.85);
    }

    if (sheet && config.punchFrame) {
        const impactPop = Math.sin(Math.min(1, t * 1.4) * Math.PI);
        const jitterX = t > 0.25 && t < 0.85 ? Math.sin(t * 60) * 3 : 0;
        drawScaledSprite(
            ctx,
            sheet,
            config.punchFrame,
            { x: to.x + jitterX, y: to.y },
            2.1 + impactPop * 0.35,
            1 - Math.max(0, (t - 0.75) * 4)
        );
    }
}

export function renderMoveEffect({
    ctx,
    from,
    to,
    moveName,
    moveType,
    moveCategory,
    boostStat,
    progress,
}: MoveEffectParams): void {
    const t = clamp01(progress);
    const slug = normalizeSlug(moveName);
    const glow = TYPE_GLOW[(moveType || "normal").toLowerCase()] ?? TYPE_GLOW.normal;

    if (moveCategory === "status") {
        if (slug === "protect" || slug === "detect") {
            drawProtectBarrier(ctx, from, slug === "detect", t);
        } else if (boostStat) {
            drawStatBoostEnergy(ctx, from, boostStat, t);
        } else {
            drawStatusPulse(ctx, from, glow, t);
        }
        return;
    }

    const punchConfig = ELEMENTAL_PUNCH_MOVES[slug];
    if (punchConfig) {
        drawElementalPunch(ctx, ensureSpriteSheet(), punchConfig, to, moveType, t);
        return;
    }

    if (
        slug.includes("earthquake") ||
        slug.includes("magnitude") ||
        slug.includes("quake")
    ) {
        drawEarthquakeFieldEffect(ctx, from, to, glow, t);
        return;
    }

    if (moveCategory === "special") {
        drawSpecialProjectile(ctx, from, to, glow, slug, moveType, t);
        return;
    }

    drawPhysicalImpact(ctx, from, to, glow, slug, t);
}

export function renderDebugCrop(ctx: CanvasRenderingContext2D, crop: DebugCropConfig): void {
    if (!crop.enabled) return;
    const sheet = ensureSpriteSheet();
    if (!sheet) return;

    const scale = crop.scale ?? 3;
    const [dw, dh, pad] = [crop.sw * scale, crop.sh * scale, 10];
    const totalW = Math.max(dw + pad * 2, 185);
    const totalH = dh + pad * 2 + 22;
    const boxX = Math.max(16, ctx.canvas.width - totalW - 20);
    const boxY = 24;

    ctx.save();
    ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.fillRect(boxX, boxY, totalW, totalH);
    ctx.strokeRect(boxX, boxY, totalW, totalH);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(getCleanFrameCanvas(sheet, crop), boxX + pad, boxY + pad, dw, dh);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "11px monospace";
    ctx.fillText(
        `sx:${crop.sx} sy:${crop.sy} sw:${crop.sw} sh:${crop.sh}`,
        boxX + pad,
        boxY + pad + dh + 15
    );
    ctx.restore();
}