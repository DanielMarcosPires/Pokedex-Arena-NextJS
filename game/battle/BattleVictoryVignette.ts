import { AssetLoader } from "@/game/engine/graphics/AssetLoader";
import type { BattleCombatant } from "./BattleStats";

export interface VictoryVignetteOptions {
    width: number;
    height: number;
    elapsed: number;
    winnerLabel: string;
    winnerSide: "player" | "enemy";
    featuredPokemon?: BattleCombatant;
    primaryImageKey: string;
    fallbackImageKey: string;
}

export function renderBattleVictoryVignette(
    ctx: CanvasRenderingContext2D,
    assets: AssetLoader,
    opts: VictoryVignetteOptions
): void {
    const {
        width,
        height,
        elapsed,
        winnerLabel,
        winnerSide,
        featuredPokemon,
        primaryImageKey,
        fallbackImageKey,
    } = opts;

    const fadeIn = Math.min(1, elapsed / 0.45);
    const pulse = 1 + Math.sin(elapsed * 5) * 0.03;
    const accentColor = winnerSide === "player" ? "#facc15" : "#f87171";

    ctx.save();
    ctx.globalAlpha = fadeIn;

    // Escurecimento suave da arena atrás da vinheta
    ctx.fillStyle = "rgba(7, 11, 20, 0.78)";
    ctx.fillRect(0, 0, width, height);

    // Painel central de vitória
    const cardW = Math.min(width * 0.72, 520);
    const cardH = Math.min(height * 0.68, 320);
    const cardX = (width - cardW) / 2;
    const cardY = (height - cardH) / 2;

    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(pulse, pulse);
    ctx.translate(-width / 2, -height / 2);

    ctx.shadowColor = accentColor;
    ctx.shadowBlur = 22;
    ctx.fillStyle = "#111827";
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, 18);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.lineWidth = 3;
    ctx.strokeStyle = accentColor;
    ctx.stroke();

    // Título superior
    ctx.fillStyle = accentColor;
    ctx.font = "900 15px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("VITÓRIA NA BATALHA!", width / 2, cardY + 34);

    // Nome do vencedor
    ctx.fillStyle = "#f8fafc";
    ctx.font = "900 28px sans-serif";
    ctx.fillText(winnerLabel, width / 2, cardY + 70);

    // Imagem do Pokémon de destaque
    const img = assets.getImage(primaryImageKey) ?? assets.getImage(fallbackImageKey);
    const spriteSize = Math.min(116, cardH * 0.36);
    const spriteCenterY = cardY + cardH * 0.56;

    ctx.fillStyle = "#0b1120";
    ctx.beginPath();
    ctx.roundRect(
        width / 2 - spriteSize / 2,
        spriteCenterY - spriteSize / 2,
        spriteSize,
        spriteSize,
        14
    );
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(248, 250, 252, 0.25)";
    ctx.stroke();

    if (img && img.complete && img.naturalWidth > 0) {
        const pad = 8;
        const scale = Math.min(
            (spriteSize - pad * 2) / img.naturalWidth,
            (spriteSize - pad * 2) / img.naturalHeight
        );
        const drawW = img.naturalWidth * scale;
        const drawH = img.naturalHeight * scale;
        ctx.drawImage(
            img,
            width / 2 - drawW / 2,
            spriteCenterY - drawH / 2,
            drawW,
            drawH
        );
    }

    // Subtítulo do Pokémon
    if (featuredPokemon) {
        ctx.fillStyle = "#cbd5e1";
        ctx.font = "600 14px sans-serif";
        ctx.fillText(featuredPokemon.name, width / 2, cardY + cardH - 22);
    }

    ctx.restore();
    ctx.restore();
}