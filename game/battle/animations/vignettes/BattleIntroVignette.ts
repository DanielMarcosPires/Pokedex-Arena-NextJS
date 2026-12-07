import { AssetLoader } from "@/game/engine/graphics/AssetLoader";
import type { BattleCombatant } from "../../combatants/BattleStats";

export interface VignetteRenderOptions {
    width: number;
    height: number;
    elapsed: number;
    duration: number;
    playerLeader: BattleCombatant;
    enemyLeader: BattleCombatant;
    playerLabel: string;
    enemyLabel: string;
}

function easeOutCubic(t: number): number {
    return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t: number): number {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function drawLeaderCard(params: {
    ctx: CanvasRenderingContext2D;
    assets: AssetLoader;
    leader: BattleCombatant | undefined;
    playerName: string;
    xCenter: number;
    yCenter: number;
    elapsed: number;
    height: number;
    primaryKey: string;
    fallbackKey: string;
    accentColor: string;
}): void {
    const {
        ctx,
        assets,
        leader,
        playerName,
        xCenter,
        yCenter,
        elapsed,
        height,
        primaryKey,
        fallbackKey,
        accentColor,
    } = params;

    if (!leader) return;

    const img = assets.getImage(primaryKey) ?? assets.getImage(fallbackKey);
    const boxSize = Math.min(128, Math.floor(height * 0.24));
    const cardLift = Math.sin(elapsed * 4.2) * 3;

    ctx.save();
    ctx.translate(0, cardLift);

    ctx.shadowColor = accentColor;
    ctx.shadowBlur = 16;

    ctx.fillStyle = "#0b1220";
    ctx.beginPath();
    ctx.roundRect(
        xCenter - boxSize / 2,
        yCenter - boxSize / 2 - 14,
        boxSize,
        boxSize,
        14
    );
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = accentColor;
    ctx.stroke();

    ctx.shadowBlur = 0;

    if (img && img.complete && img.naturalWidth > 0) {
        const pad = 10;
        const maxW = boxSize - pad * 2;
        const maxH = boxSize - pad * 2;
        const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
        const drawW = img.naturalWidth * scale;
        const drawH = img.naturalHeight * scale;
        ctx.drawImage(
            img,
            xCenter - drawW / 2,
            yCenter - 14 - drawH / 2,
            drawW,
            drawH
        );
    }

    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 20px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(playerName, xCenter, yCenter + boxSize / 2 + 16);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 14px sans-serif";
    ctx.fillText(leader.name, xCenter, yCenter + boxSize / 2 + 38);

    ctx.restore();
}

export function renderBattleVignette(
    ctx: CanvasRenderingContext2D,
    assets: AssetLoader,
    opts: VignetteRenderOptions
): void {
    const { width, height, elapsed, duration, playerLeader, enemyLeader } = opts;
    if (elapsed >= duration || duration <= 0) return;

    const openDuration = 0.7;
    const openStart = Math.max(0, duration - openDuration);
    const openProgress =
        elapsed > openStart ? Math.min(1, (elapsed - openStart) / openDuration) : 0;

    const easedOpen = easeInOutCubic(openProgress);
    const slideOffset = easedOpen * (height * 0.56);

    const enterProgress = Math.min(1, elapsed / 0.45);
    const enterEase = easeOutCubic(enterProgress);
    const sideSlideIn = (1 - enterEase) * (width * 0.35);

    const pulse = 1 + Math.sin(elapsed * 8) * 0.06;

    const flashAlpha =
        openProgress > 0 && openProgress < 0.35
            ? Math.sin((openProgress / 0.35) * Math.PI) * 0.35
            : 0;

    ctx.save();

    // Cortinas superior e inferior
    ctx.fillStyle = "#090d16";
    ctx.fillRect(0, -slideOffset, width, height / 2);
    ctx.fillRect(0, height / 2 + slideOffset, width, height / 2);

    // Faixa central de confronto + linhas de velocidade
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - easedOpen * 1.15);

    const bandTop = height * 0.22 - slideOffset * 0.45;
    const bandHeight = height * 0.56;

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

    const leftX = width * 0.28 - sideSlideIn;
    const rightX = width * 0.72 + sideSlideIn;
    const centerY = height * 0.5;

    drawLeaderCard({
        ctx,
        assets,
        leader: playerLeader,
        playerName: opts.playerLabel ?? "Jogador",
        xCenter: leftX,
        yCenter: centerY,
        elapsed,
        height,
        primaryKey: "vignette_player_leader",
        fallbackKey: "player_0",
        accentColor: "#38bdf8",
    });

    drawLeaderCard({
        ctx,
        assets,
        leader: enemyLeader,
        playerName: opts.enemyLabel ?? "Oponente",
        xCenter: rightX,
        yCenter: centerY,
        elapsed,
        height,
        primaryKey: "vignette_enemy_leader",
        fallbackKey: "enemy_0",
        accentColor: "#f87171",
    });

    // Selo VS pulsante no centro
    ctx.save();
    ctx.translate(width * 0.5, centerY - 6);
    ctx.scale(pulse, pulse);
    ctx.shadowColor = "rgba(250, 204, 21, 0.65)";
    ctx.shadowBlur = 18;
    ctx.fillStyle = "#facc15";
    ctx.font = "900 34px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("VS", 0, 0);
    ctx.restore();

    // Indicador de tempo
    const maxSec = Math.max(1, Math.floor(duration));
    const secDisplay = Math.min(maxSec, Math.max(0, Math.floor(elapsed)));
    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 12px monospace";
    ctx.textAlign = "center";
    ctx.fillText(
        `00:${String(secDisplay).padStart(2, "0")}`,
        width * 0.5,
        height - 24
    );

    ctx.restore();

    // Linhas de abertura
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, height * 0.5 - slideOffset);
    ctx.lineTo(width, height * 0.5 - slideOffset);
    ctx.moveTo(0, height * 0.5 + slideOffset);
    ctx.lineTo(width, height * 0.5 + slideOffset);
    ctx.stroke();

    if (flashAlpha > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha})`;
        ctx.fillRect(0, 0, width, height);
    }

    ctx.restore();
}