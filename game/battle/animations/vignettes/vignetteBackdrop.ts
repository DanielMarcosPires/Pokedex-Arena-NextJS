import type { VignetteTimeline } from "./vignetteMotion";

export function renderCurtainsAndBand(
    ctx: CanvasRenderingContext2D,
    params: {
        width: number;
        height: number;
        elapsed: number;
        timeline: VignetteTimeline;
    }
): { bandTop: number; bandHeight: number } {
    const { width, height, elapsed, timeline } = params;
    const { slideOffset, easedOpen } = timeline;

    ctx.fillStyle = "#090d16";
    ctx.fillRect(0, -slideOffset, width, height / 2);
    ctx.fillRect(0, height / 2 + slideOffset, width, height / 2);

    const bandTop = height * 0.22 - slideOffset * 0.45;
    const bandHeight = height * 0.56;

    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - easedOpen * 1.15);

    ctx.fillStyle = "#131c2e";
    ctx.fillRect(0, bandTop, width, bandHeight);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, bandTop, width, bandHeight);
    ctx.clip();

    const streakCount = 14;
    for (let i = 0; i < streakCount; i++) {
        const speed = 420 + (i % 4) * 140;
        const rawX = ((elapsed * speed + i * 190) % (width + 240)) - 120;
        const yPos = bandTop + ((i + 0.5) / streakCount) * bandHeight;
        const streakLen = 55 + (i % 3) * 35;

        ctx.strokeStyle =
            i % 2 === 0
                ? "rgba(56, 189, 248, 0.22)"
                : "rgba(250, 204, 21, 0.16)";
        ctx.lineWidth = i % 3 === 0 ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.moveTo(rawX, yPos);
        ctx.lineTo(rawX + streakLen, yPos - 14);
        ctx.stroke();
    }

    const glowGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        8,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.35
    );
    glowGrad.addColorStop(0, "rgba(250, 204, 21, 0.22)");
    glowGrad.addColorStop(0.5, "rgba(56, 189, 248, 0.12)");
    glowGrad.addColorStop(1, "rgba(19, 28, 46, 0)");
    ctx.fillStyle = glowGrad;
    ctx.fillRect(0, bandTop, width, bandHeight);

    ctx.restore();

    return { bandTop, bandHeight };
}

export function renderOpeningBordersAndFlash(
    ctx: CanvasRenderingContext2D,
    params: {
        width: number;
        height: number;
        slideOffset: number;
        flashAlpha: number;
    }
): void {
    const { width, height, slideOffset, flashAlpha } = params;

    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, height * 0.5 - slideOffset);
    ctx.lineTo(width, height * 0.5 - slideOffset);
    ctx.stroke();

    ctx.strokeStyle = "#f87171";
    ctx.beginPath();
    ctx.moveTo(0, height * 0.5 + slideOffset);
    ctx.lineTo(width, height * 0.5 + slideOffset);
    ctx.stroke();

    if (flashAlpha > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha})`;
        ctx.fillRect(0, 0, width, height);
    }
}