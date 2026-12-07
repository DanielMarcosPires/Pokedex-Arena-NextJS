import { AssetLoader } from "@/game/engine/graphics/AssetLoader";
import type { BattleCombatant } from "../../combatants/BattleStats";

export type VictoryWinnerSide = "player" | "enemy";

export interface VictoryVignetteRenderOptions {
    width: number;
    height: number;
    elapsed: number;
    winnerLabel: string;
    winnerSide: VictoryWinnerSide;
    featuredPokemon: BattleCombatant;
    primaryImageKey: string;
    fallbackImageKey: string;
}

function easeOutCubic(t: number): number {
    return 1 - Math.pow(1 - t, 3);
}

function resolveReadyImage(
    assets: AssetLoader,
    primaryKey: string,
    fallbackKey: string
): HTMLImageElement | HTMLCanvasElement | ImageBitmap | undefined {
    const primary = assets.getImage(primaryKey);
    if (primary && "complete" in primary && primary.complete && primary.naturalWidth > 0) {
        return primary;
    }

    const fallback = assets.getImage(fallbackKey);
    if (fallback && "complete" in fallback && fallback.complete && fallback.naturalWidth > 0) {
        return fallback;
    }

    return primary ?? fallback;
}

export function renderBattleVictoryVignette(
    ctx: CanvasRenderingContext2D,
    assets: AssetLoader,
    opts: VictoryVignetteRenderOptions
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

    if (width <= 0 || height <= 0) return;

    const safeElapsed = Math.max(0, elapsed);
    const enterProgress = Math.min(1, safeElapsed / 0.45);
    const enterEase = easeOutCubic(enterProgress);
    const slideOffsetY = (1 - enterEase) * Math.min(120, height * 0.25);
    const floatY = Math.sin(safeElapsed * 3.5) * 4;

    const isPlayerWin = winnerSide === "player";
    const accentColor = isPlayerWin ? "#38bdf8" : "#f87171";
    const badgeBg = isPlayerWin
        ? "rgba(56, 189, 248, 0.16)"
        : "rgba(248, 113, 113, 0.16)";
    const titleText = isPlayerWin ? "VITÓRIA!" : "DERROTA";

    ctx.save();

    // Véu escuro suave sobre a arena finalizada
    ctx.fillStyle = "rgba(6, 10, 18, 0.68)";
    ctx.fillRect(0, 0, width, height);

    const panelWidth = Math.min(440, width * 0.82);
    const panelHeight = Math.min(260, height * 0.66);
    const panelX = (width - panelWidth) / 2;
    const panelY = (height - panelHeight) / 2 + slideOffsetY;

    // Cartão central da vinheta de vitória
    ctx.save();
    ctx.shadowColor = accentColor;
    ctx.shadowBlur = 22;

    ctx.fillStyle = "#0b1220";
    ctx.beginPath();
    ctx.roundRect(panelX, panelY, panelWidth, panelHeight, 18);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = accentColor;
    ctx.stroke();

    // Faixa superior de resultado
    const headerHeight = 40;
    ctx.fillStyle = badgeBg;
    ctx.beginPath();
    ctx.roundRect(panelX + 1, panelY + 1, panelWidth - 2, headerHeight, [17, 17, 0, 0]);
    ctx.fill();

    ctx.fillStyle = accentColor;
    ctx.font = "900 18px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(titleText, width / 2, panelY + headerHeight / 2 + 1);

    // Moldura e sprite/arte do Pokémon destaque
    const spriteBoxSize = Math.min(104, Math.floor(panelHeight * 0.42));
    const spriteBoxX = width / 2 - spriteBoxSize / 2;
    const spriteBoxY = panelY + headerHeight + 18 + floatY;

    ctx.fillStyle = "#131c2e";
    ctx.beginPath();
    ctx.roundRect(spriteBoxX, spriteBoxY, spriteBoxSize, spriteBoxSize, 14);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
    ctx.stroke();

    const image = resolveReadyImage(assets, primaryImageKey, fallbackImageKey);
    if (image && "naturalWidth" in image && image.naturalWidth > 0 && image.naturalHeight > 0) {
        const pad = 10;
        const maxW = spriteBoxSize - pad * 2;
        const maxH = spriteBoxSize - pad * 2;
        const scale = Math.min(maxW / image.naturalWidth, maxH / image.naturalHeight);
        const drawW = image.naturalWidth * scale;
        const drawH = image.naturalHeight * scale;

        ctx.drawImage(
            image,
            width / 2 - drawW / 2,
            spriteBoxY + spriteBoxSize / 2 - drawH / 2,
            drawW,
            drawH
        );
    }

    // Nome do vencedor e do Pokémon destaque
    const textBaseY = spriteBoxY + spriteBoxSize + 22;
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 20px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(`Vencedor: ${winnerLabel}`, width / 2, textBaseY);

    if (featuredPokemon?.name) {
        ctx.fillStyle = "#cbd5e1";
        ctx.font = "600 14px sans-serif";
        ctx.fillText(featuredPokemon.name, width / 2, textBaseY + 22);
    }

    ctx.restore();
    ctx.restore();
}