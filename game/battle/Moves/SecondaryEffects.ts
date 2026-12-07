import type { Point2D } from "./MoveEffects";

export type SecondaryEffectKind =
    | "recoil"
    | "drain"
    | "heal";

interface SecondaryEffectOptions {
    ctx: CanvasRenderingContext2D;
    kind: SecondaryEffectKind;
    from: Point2D;
    to: Point2D;
    progress: number;
}

export function renderSecondaryEffect({
    ctx,
    kind,
    from,
    to,
    progress,
}: SecondaryEffectOptions): void {
    const t = Math.max(0, Math.min(1, progress));

    ctx.save();

    switch (kind) {
        case "recoil": {
            const radius = 15 + t * 45;

            ctx.globalAlpha = 1 - t;
            ctx.strokeStyle = "#f87171";
            ctx.lineWidth = 4;

            ctx.beginPath();
            ctx.arc(to.x, to.y, radius, 0, Math.PI * 2);
            ctx.stroke();

            break;
        }

        case "drain": {
            for (let i = 0; i < 8; i++) {
                const p = Math.max(
                    0,
                    Math.min(1, t * 1.6 - i * 0.08)
                );

                const x = from.x + (to.x - from.x) * p;
                const y =
                    from.y +
                    (to.y - from.y) * p -
                    Math.sin(p * Math.PI) * 35;

                ctx.globalAlpha = Math.sin(p * Math.PI);
                ctx.fillStyle = "#86efac";
                ctx.shadowColor = "#22c55e";
                ctx.shadowBlur = 12;

                ctx.beginPath();
                ctx.arc(x, y, 5, 0, Math.PI * 2);
                ctx.fill();
            }

            break;
        }

        case "heal": {
            for (let i = 0; i < 12; i++) {
                const angle = (i / 12) * Math.PI * 2;
                const radius = 35 + Math.sin(t * Math.PI) * 15;

                const x = to.x + Math.cos(angle) * radius;
                const y =
                    to.y +
                    Math.sin(angle) * radius -
                    t * 45;

                ctx.globalAlpha = Math.sin(t * Math.PI);
                ctx.fillStyle = "#86efac";
                ctx.shadowColor = "#4ade80";
                ctx.shadowBlur = 10;

                ctx.fillRect(x - 2, y - 7, 4, 14);
                ctx.fillRect(x - 7, y - 2, 14, 4);
            }

            break;
        }
    }

    ctx.restore();
}