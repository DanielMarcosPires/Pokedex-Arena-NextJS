import { StatBoostTarget } from "../../BattleRules";
import {
    clamp01,
    drawCircle,
    lerp,
    STAT_BOOST_COLORS,
    type Point2D,
} from "./moveEffectsCatalog";

export function drawProtectBarrier(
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

export function drawStatBoostEnergy(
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

export function drawStatusPulse(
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

export function drawEarthquakeFieldEffect(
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