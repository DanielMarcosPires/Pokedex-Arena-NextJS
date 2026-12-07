import { ensureSpriteSheet, getCleanFrameCanvas } from "./SpriteSheetCache";
import {
    clamp01,
    drawCircle,
    drawScaledSprite,
    drawSlashLine,
    ELEMENTAL_PUNCH_MOVES,
    getTypeGlowColor,
    lerp,
    normalizeSlug,
    type DebugCropConfig,
    type ElementalPunchConfig,
    type MoveEffectParams,
    type Point2D,
} from "./moveEffectsCatalog";
import {
    drawEarthquakeFieldEffect,
    drawProtectBarrier,
    drawStatBoostEnergy,
    drawStatusPulse,
} from "./statusAndFieldEffects";

export type { DebugCropConfig, ElementalPunchConfig, MoveEffectParams, Point2D };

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
            const jitter =
                i === 0 || i === segments ? 0 : Math.sin(t * 50 + i * 2.9) * 16;
            if (i === 0) ctx.moveTo(bx, by - jitter);
            else ctx.lineTo(bx, by - jitter);
        }
        ctx.stroke();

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
        const isStream = slug.includes("flame") || slug.includes("blast");
        const count = isStream ? 6 : 4;

        for (let i = 0; i < count; i++) {
            const offsetT = clamp01(travel - i * (isStream ? 0.06 : 0.1));
            const flamePos = {
                x: lerp(from.x, to.x, offsetT) + Math.sin(t * 30 + i * 1.7) * 9,
                y: lerp(from.y, to.y, offsetT) + Math.cos(t * 28 + i * 2.1) * 9,
            };
            const radius =
                (isStream ? 15 : 11) - i * 1.2 + Math.sin(t * Math.PI * 4 + i) * 3;
            drawCircle(
                ctx,
                flamePos,
                Math.max(4, radius),
                color,
                (1 - t * 0.5) * 0.8
            );
            drawCircle(
                ctx,
                flamePos,
                Math.max(2, radius * 0.45),
                "#fde047",
                (1 - t * 0.5) * 0.9
            );
        }
    } else {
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

    ctx.globalAlpha = clamp01(1 - t * 0.45);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 7, 0, Math.PI * 2);
    ctx.fill();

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
        const slashAngle = -0.65;
        for (let i = -1; i <= 1; i++) {
            const perpX = -Math.sin(slashAngle) * (i * 9);
            const perpY = Math.cos(slashAngle) * (i * 9);
            drawSlashLine(
                ctx,
                to.x + perpX,
                to.y + perpY,
                slashAngle,
                34,
                3,
                color,
                alpha
            );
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
        drawCircle(
            ctx,
            impactCenter,
            isHeavy ? 14 : 10,
            color,
            (1 - t * 0.6) * 0.75
        );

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

function drawElementalPunch(
    ctx: CanvasRenderingContext2D,
    sheet: HTMLImageElement | null,
    config: ElementalPunchConfig,
    to: Point2D,
    moveType: string,
    t: number
): void {
    const glow = getTypeGlowColor(moveType);

    if (sheet && config.explosionFrames.length > 0) {
        const idx = Math.min(
            config.explosionFrames.length - 1,
            Math.floor(t * config.explosionFrames.length)
        );
        drawScaledSprite(
            ctx,
            sheet,
            config.explosionFrames[idx]!,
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
    statusTarget = "self",
    progress,
}: MoveEffectParams): void {
    const t = clamp01(progress);
    const slug = normalizeSlug(moveName);
    const glow = getTypeGlowColor(moveType);

    if (moveCategory === "status") {
        const anchor = statusTarget === "enemy" ? to : from;
        if (slug === "protect" || slug === "detect") {
            drawProtectBarrier(ctx, from, slug === "detect", t);
        } else if (boostStat) {
            drawStatBoostEnergy(ctx, from, boostStat, t);
        } else {
            drawStatusPulse(ctx, anchor, glow, t);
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

export function renderDebugCrop(
    ctx: CanvasRenderingContext2D,
    crop: DebugCropConfig
): void {
    if (!crop.enabled || crop.sw <= 0 || crop.sh <= 0) return;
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
    ctx.drawImage(
        getCleanFrameCanvas(sheet, crop),
        boxX + pad,
        boxY + pad,
        dw,
        dh
    );

    ctx.fillStyle = "#f8fafc";
    ctx.font = "11px monospace";
    ctx.fillText(
        `sx:${crop.sx} sy:${crop.sy} sw:${crop.sw} sh:${crop.sh}`,
        boxX + pad,
        boxY + pad + dh + 15
    );
    ctx.restore();
}