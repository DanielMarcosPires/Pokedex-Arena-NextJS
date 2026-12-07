export type BattleTerrain =
    | "none"
    | "grassy"
    | "electric"
    | "misty"
    | "psychic";

export function renderTerrainEffect(
    ctx: CanvasRenderingContext2D,
    terrain: BattleTerrain,
    width: number,
    height: number,
    elapsed: number
): void {
    if (terrain === "none") return;

    ctx.save();

    switch (terrain) {
        case "grassy":
            renderGrassyTerrain(ctx, width, height, elapsed);
            break;

        case "electric":
            renderElectricTerrain(ctx, width, height, elapsed);
            break;

        case "misty":
            renderMistyTerrain(ctx, width, height, elapsed);
            break;

        case "psychic":
            renderPsychicTerrain(ctx, width, height, elapsed);
            break;
            break;
    }

    ctx.restore();
}

function renderGrassyTerrain(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    elapsed: number
): void {
    const gradient = ctx.createLinearGradient(
        0,
        height * 0.25,
        0,
        height
    );

    gradient.addColorStop(0, "rgba(40, 180, 60, 0)");
    gradient.addColorStop(0.5, "rgba(40, 180, 60, 0.20)");
    gradient.addColorStop(1, "rgba(30, 160, 50, 0.45)");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    // Partículas de energia natural.
    for (let i = 0; i < 30; i++) {
        const x = (i * 137.5) % width;

        const y = height - (
            (elapsed * 18 + i * 47) %
            (height * 0.65)
        );

        const opacity =
            0.35 + Math.sin(elapsed * 2 + i) * 0.2;

        ctx.beginPath();
        ctx.fillStyle = `rgba(170, 255, 100, ${opacity})`;
        ctx.arc(x, y, 2.5, 0, Math.PI * 2);
        ctx.fill();
    }
}

function renderElectricTerrain(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    elapsed: number
): void {
    const gradient = ctx.createLinearGradient(
        0, height * 0.25,
        0, height
    );

    gradient.addColorStop(0, "rgba(255, 220, 40, 0)");
    gradient.addColorStop(0.5, "rgba(255, 220, 40, 0.15)");
    gradient.addColorStop(1, "rgba(255, 200, 20, 0.40)");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    const frame = Math.floor(elapsed * 8);

    ctx.lineWidth = 2;
    ctx.shadowColor = "#ffeb3b";
    ctx.shadowBlur = 8;

    for (let i = 0; i < 15; i++) {
        const pulse = Math.sin(elapsed * 5 + i * 2);

        if (pulse < 0.4) continue;

        const x = (i * 137 + frame * 53) % width;

        const y = height * 0.35 +
            ((i * 67 + frame * 29) % (height * 0.65));

        ctx.strokeStyle = `rgba(255, 245, 130, ${pulse})`;

        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 12, y + 5);
        ctx.lineTo(x + 5, y + 12);
        ctx.lineTo(x + 22, y + 18);
        ctx.stroke();
    }
}

function renderMistyTerrain(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    elapsed: number
): void {
    const gradient = ctx.createLinearGradient(
        0, height * 0.2,
        0, height
    );

    gradient.addColorStop(0, "rgba(255, 170, 220, 0)");
    gradient.addColorStop(0.5, "rgba(255, 170, 220, 0.15)");
    gradient.addColorStop(1, "rgba(240, 130, 210, 0.35)");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    for (let i = 0; i < 12; i++) {
        const radius = 65 + (i % 4) * 25;

        const x =
            ((i * 157 + elapsed * (12 + i % 3)) %
                (width + radius * 2)) - radius;

        const y =
            height * 0.60 +
            Math.sin(elapsed * 0.5 + i) * height * 0.20;

        ctx.save();

        ctx.translate(x, y);
        ctx.scale(1, 0.35);

        const mist = ctx.createRadialGradient(
            0, 0, 0,
            0, 0, radius
        );

        mist.addColorStop(0, "rgba(255, 200, 235, 0.25)");
        mist.addColorStop(0.5, "rgba(255, 180, 225, 0.12)");
        mist.addColorStop(1, "rgba(255, 180, 225, 0)");

        ctx.fillStyle = mist;

        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }
}

function renderPsychicTerrain(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    elapsed: number
): void {
    const gradient = ctx.createLinearGradient(
        0, height * 0.15,
        0, height
    );

    gradient.addColorStop(0, "rgba(180, 80, 255, 0)");
    gradient.addColorStop(0.5, "rgba(180, 80, 255, 0.20)");
    gradient.addColorStop(1, "rgba(150, 50, 240, 0.40)");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    const centerX = width * 0.5;
    const centerY = height * 0.7;

    ctx.lineWidth = 2;
    ctx.shadowColor = "#e879f9";
    ctx.shadowBlur = 10;

    for (let i = 0; i < 7; i++) {
        const progress = (elapsed * 0.35 + i / 7) % 1;

        const radius = 10 + progress * width * 0.65;
        const opacity = Math.sin(progress * Math.PI) * 0.55;

        ctx.strokeStyle = `rgba(225, 150, 255, ${opacity})`;

        ctx.beginPath();

        ctx.ellipse(
            centerX,
            centerY,
            radius,
            radius * 0.35,
            0,
            0,
            Math.PI * 2
        );

        ctx.stroke();
    }

    ctx.shadowBlur = 0;

    // Partículas de energia psíquica.
    for (let i = 0; i < 20; i++) {
        const x = (i * 137.5) % width;

        const y = height -
            ((elapsed * 22 + i * 37) % (height * 0.8));

        const opacity =
            0.4 + Math.sin(elapsed * 3 + i) * 0.25;

        ctx.fillStyle = `rgba(235, 170, 255, ${opacity})`;

        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
    }
}