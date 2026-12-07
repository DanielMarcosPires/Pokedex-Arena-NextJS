import type { Engine } from "@/game/engine/core/Engine";

import type { BattleTerrain } from "../animations/effects/TerrainEffects";

import type { AssetLoader } from "@/game/engine/graphics/AssetLoader";
import { getEffectivenessBadge, getMoveEffectiveness } from "../BattleRules";
import { getMoveCanvasTheme } from "../animations/moves/MoveStyles";
import type { BattleCombatant, CanvasPokeballState } from "../../scenes/BattleScene";
import type { BattleRenderState, BattleSide } from "./BattleRenderer";
import {
    getArenaLayout,
    getBattleCanvasControlLayout,
    getBattleCanvasSwitchLayout,
    truncateCanvasText,
    wrapCanvasText,
} from "./battleRendererLayout";

export interface PokeballBoxOptions {
    side: "player" | "enemy";
    radius: number;
    gap: number;
}

export interface StatusBadgeStyle {
    label: string;
    bg: string;
    fg: string;
    border: string;
}

const TERRAIN_HUD_STYLES = {
    grassy: {
        name: "Grassy Terrain",
        background: "#183e29",
        border: "#4ade80",
        text: "#bbf7d0",
    },
    electric: {
        name: "Electric Terrain",
        background: "#423a1b",
        border: "#eab308",
        text: "#fef08a",
    },
    misty: {
        name: "Misty Terrain",
        background: "#492b42",
        border: "#f9a8d4",
        text: "#fce7f3",
    },
    psychic: {
        name: "Psychic Terrain",
        background: "#392554",
        border: "#c084fc",
        text: "#e9d5ff",
    },
} as const;

const EMPTY_STATUS_BADGE: StatusBadgeStyle = {
    label: "",
    bg: "",
    fg: "",
    border: "",
};

const PARTY_SLOT_COUNT = 6;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOwn(record: Record<string, unknown>, key: string): boolean {
    return Object.prototype.hasOwnProperty.call(record, key);
}

function readFiniteNumber(value: unknown, fallback: number): number {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function readNonEmptyString(value: unknown, fallback: string): string {
    if (typeof value !== "string") {
        return fallback;
    }
    const clean = value.trim();
    return clean.length > 0 ? clean : fallback;
}

function isHtmlImageElement(img: unknown): img is HTMLImageElement {
    return typeof HTMLImageElement !== "undefined" && img instanceof HTMLImageElement;
}

function drawRoundedPanel(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number,
    fillStyle: string,
    strokeStyle: string,
    lineWidth: number
): void {
    const safeW = Math.max(0, w);
    const safeH = Math.max(0, h);
    if (safeW <= 0 || safeH <= 0) {
        return;
    }

    const maxRadius = Math.min(safeW / 2, safeH / 2);
    const r = Math.max(0, Math.min(radius, maxRadius));

    ctx.save();
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
        ctx.roundRect(x, y, safeW, safeH, r);
    } else {
        ctx.rect(x, y, safeW, safeH);
    }
    ctx.fillStyle = fillStyle;
    ctx.fill();

    if (lineWidth > 0) {
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
    }
    ctx.restore();
}

export function drawPartyPokeballsInBox(
    ctx: CanvasRenderingContext2D,
    states: CanvasPokeballState[],
    startX: number,
    centerY: number,
    options: PokeballBoxOptions
): void {
    const isEnemy = options.side === "enemy";
    const radius = options.radius > 0 ? options.radius : 5;
    const gap = options.gap > 0 ? options.gap : 14;
    const safeStates = Array.isArray(states) ? states : [];

    const list: CanvasPokeballState[] = [];
    for (let i = 0; i < PARTY_SLOT_COUNT; i += 1) {
        if (i < safeStates.length) {
            list.push(safeStates[i]);
        } else {
            list.push("empty");
        }
    }

    ctx.save();

    for (let idx = 0; idx < list.length; idx += 1) {
        const pokeballState = list[idx];
        const cx = startX + idx * gap;
        const isEmpty = pokeballState === "empty";
        const isFainted = pokeballState === "fainted";
        const isActive = pokeballState === "active";

        let topColor = "#ef4444";
        if (isEmpty) {
            topColor = "#334155";
        } else if (isFainted) {
            topColor = "#475569";
        } else if (isEnemy) {
            topColor = "#fb7185";
        }

        let strokeColor = "#cbd5e1";
        if (isActive) {
            strokeColor = isEnemy ? "#fecdd3" : "#bae6fd";
        } else if (isEmpty) {
            strokeColor = "#334155";
        }

        let alpha = 1;
        if (isEmpty) {
            alpha = 0.35;
        } else if (isFainted) {
            alpha = 0.45;
        }
        ctx.globalAlpha = alpha;

        ctx.beginPath();
        ctx.arc(cx, centerY, radius, Math.PI, 0, false);
        ctx.closePath();
        ctx.fillStyle = topColor;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(cx, centerY, radius, 0, Math.PI, false);
        ctx.closePath();
        ctx.fillStyle = isFainted ? "#1e293b" : "#0f172a";
        ctx.fill();

        ctx.beginPath();
        ctx.arc(cx, centerY, radius, 0, Math.PI * 2);
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = isActive ? 1.6 : 1.2;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(cx - radius + 1, centerY);
        ctx.lineTo(cx + radius - 1, centerY);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, centerY, Math.max(1.8, radius * 0.34), 0, Math.PI * 2);
        ctx.fillStyle = isFainted ? "#64748b" : "#f8fafc";
        ctx.fill();
        ctx.stroke();
    }

    ctx.restore();
}

function getStatusBadgeStyle(status: string): StatusBadgeStyle {
    const cleanStatus = readNonEmptyString(status, "");
    switch (cleanStatus) {
        case "poison":
            return { label: "PSN", bg: "#9333ea", fg: "#faf5ff", border: "#d8b4fe" };
        case "bad-poison":
            return { label: "TOX", bg: "#7e22ce", fg: "#faf5ff", border: "#e9d5ff" };
        case "sleep":
            return { label: "SLP", bg: "#475569", fg: "#fef3c7", border: "#cbd5e1" };
        case "burn":
            return { label: "BRN", bg: "#c2410c", fg: "#fff7ed", border: "#fdba74" };
        case "paralysis":
            return { label: "PAR", bg: "#a16207", fg: "#fefce8", border: "#fde047" };
        case "freeze":
            return { label: "FRZ", bg: "#0369a1", fg: "#f0f9ff", border: "#7dd3fc" };
        default:
            return EMPTY_STATUS_BADGE;
    }
}

function drawStatusPill(
    ctx: CanvasRenderingContext2D,
    status: string,
    x: number,
    y: number
): number {
    const style = getStatusBadgeStyle(status);
    if (style.label.length === 0) {
        return 0;
    }

    ctx.save();
    ctx.font = "bold 9px sans-serif";
    const padX = 5;
    const h = 14;
    const w = Math.max(24, Math.ceil(ctx.measureText(style.label).width) + padX * 2);

    drawRoundedPanel(ctx, x, y, w, h, 3, style.bg, style.border, 1);

    ctx.fillStyle = style.fg;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(style.label, x + w / 2, y + h / 2);
    ctx.restore();

    return w;
}

export function drawHpBox(
    ctx: CanvasRenderingContext2D,
    _renderer: Engine["renderer"],
    x: number,
    y: number,
    combatant: BattleCombatant,
    side: BattleSide,
    pokeballs: CanvasPokeballState[]
): void {
    const boxW = 232;
    const boxH = 74;
    const combatantName = readNonEmptyString(combatant.name, "");
    const currentHp = Math.max(0, readFiniteNumber(combatant.currentHp, 0));
    const maxHp = Math.max(1, readFiniteNumber(combatant.maxHp, 1));
    const ratio = Math.max(0, Math.min(1, currentHp / maxHp));

    let barColor = "#ef4444";
    if (ratio > 0.5) {
        barColor = "#22c55e";
    } else if (ratio > 0.2) {
        barColor = "#eab308";
    }

    drawRoundedPanel(ctx, x, y, boxW, boxH, 8, "#0f172a", "#94a3b8", 2);

    const nameFont = "bold 13px sans-serif";
    const hpFont = "bold 12px sans-serif";
    const padX = 12;
    const headerCenterY = y + 17;
    const maxNameWidth = Math.max(40, boxW - 105);
    const displayName = truncateCanvasText(ctx, combatantName, maxNameWidth);

    ctx.save();
    ctx.font = nameFont;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#f8fafc";
    ctx.fillText(displayName, x + padX, headerCenterY);
    const nameWidth = ctx.measureText(displayName).width;
    ctx.restore();

    const statusText = readNonEmptyString(combatant.status, "");
    const badgeWidth = drawStatusPill(
        ctx,
        statusText,
        x + padX + nameWidth + 6,
        headerCenterY - 7
    );
    void badgeWidth;

    const hpLabel = `${currentHp}/${maxHp}`;
    ctx.save();
    ctx.font = hpFont;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#e2e8f0";
    ctx.fillText(hpLabel, x + boxW - padX, headerCenterY);
    ctx.restore();

    const barX = x + padX;
    const barY = y + 31;
    const barW = boxW - padX * 2;
    const barH = 12;
    const fillW = Math.max(0, barW * ratio);

    drawRoundedPanel(ctx, barX, barY, barW, barH, 6, "#1e293b", "#334155", 1);
    if (fillW > 0) {
        drawRoundedPanel(ctx, barX, barY, fillW, barH, 6, barColor, barColor, 0);
    }

    const safePokeballs = Array.isArray(pokeballs) ? pokeballs : [];
    if (safePokeballs.length > 0) {
        drawPartyPokeballsInBox(ctx, safePokeballs, x + padX + 4, y + 58, {
            side,
            radius: 5,
            gap: 14,
        });
    }
}

export function drawCanvasSwitchModal(
    ctx: CanvasRenderingContext2D,
    _renderer: Engine["renderer"],
    assets: AssetLoader,
    width: number,
    height: number,
    state: BattleRenderState
): void {
    const options = Array.isArray(state.switchOptions) ? state.switchOptions : [];
    if (state.phase !== "switching" || options.length === 0) {
        return;
    }

    const canCancel = Boolean(state.canCancelSwitch);
    const layout = getBattleCanvasSwitchLayout(
        width,
        height,
        options.length,
        canCancel
    );

    const panelX = isRecord(layout.panelRect)
        ? readFiniteNumber(layout.panelRect.x, 0)
        : 0;
    const panelY = isRecord(layout.panelRect)
        ? readFiniteNumber(layout.panelRect.y, 0)
        : 0;
    const panelW = isRecord(layout.panelRect)
        ? readFiniteNumber(layout.panelRect.width, 0)
        : 0;
    const panelH = isRecord(layout.panelRect)
        ? readFiniteNumber(layout.panelRect.height, 0)
        : 0;

    ctx.save();
    ctx.fillStyle = "rgba(2, 6, 23, 0.72)";
    ctx.fillRect(0, 0, width, height);

    drawRoundedPanel(
        ctx,
        panelX,
        panelY,
        panelW,
        panelH,
        8,
        "#0f172a",
        state.isGuestControl ? "#22d3ee" : "#38bdf8",
        2
    );

    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 14px sans-serif";
    ctx.fillText("Escolher Pokémon para trocar", panelX + 16, panelY + 20);

    const optionRects = Array.isArray(layout.optionRects) ? layout.optionRects : [];
    for (let index = 0; index < optionRects.length; index += 1) {
        if (index >= options.length) {
            break;
        }
        const rect = optionRects[index];
        const opt = options[index];
        const rectX = readFiniteNumber(rect.x, 0);
        const rectY = readFiniteNumber(rect.y, 0);
        const rectW = readFiniteNumber(rect.width, 0);
        const rectH = readFiniteNumber(rect.height, 0);
        const optPartyIndex = Math.max(0, readFiniteNumber(opt.partyIndex, 0));
        const optName = readNonEmptyString(opt.name, "");
        const optHp = Math.max(0, readFiniteNumber(opt.hp, 0));
        const optMaxHp = Math.max(1, readFiniteNumber(opt.maxHp, 1));
        const unavailable =
            Boolean(opt.active) || Boolean(opt.fainted) || Boolean(opt.disabled);

        ctx.save();
        if (unavailable) {
            ctx.globalAlpha = 0.5;
        }
        drawRoundedPanel(
            ctx,
            rectX,
            rectY,
            rectW,
            rectH,
            6,
            unavailable ? "#1e293b" : "#172554",
            unavailable
                ? "#475569"
                : state.isGuestControl
                    ? "#22d3ee"
                    : "#60a5fa",
            1.5
        );

        const sprite = assets.getImage(`player_${optPartyIndex}`);
        if (isHtmlImageElement(sprite)) {
            ctx.drawImage(
                sprite,
                rectX + 24 - 18,
                rectY + rectH / 2 - 18,
                36,
                36
            );
        }

        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillStyle = "#f8fafc";
        ctx.font = "bold 13px sans-serif";
        ctx.fillText(
            truncateCanvasText(ctx, optName, Math.max(0, rectW - 56)),
            rectX + 48,
            rectY + 10
        );

        let statusText = `HP ${optHp}/${optMaxHp}`;
        if (opt.active) {
            statusText = "Em campo";
        } else if (opt.fainted) {
            statusText = "Nocauteado";
        }

        ctx.fillStyle = opt.fainted ? "#fca5a5" : "#cbd5e1";
        ctx.font = "11px sans-serif";
        ctx.fillText(
            truncateCanvasText(ctx, statusText, Math.max(0, rectW - 56)),
            rectX + 48,
            rectY + 28
        );
        ctx.restore();
    }

    const cancelRect = isRecord(layout.cancelRect) ? layout.cancelRect : null;
    if (cancelRect !== null) {
        const cancelX = readFiniteNumber(cancelRect.x, 0);
        const cancelY = readFiniteNumber(cancelRect.y, 0);
        const cancelW = readFiniteNumber(cancelRect.width, 0);
        const cancelH = readFiniteNumber(cancelRect.height, 0);
        if (cancelW > 0 && cancelH > 0) {
            drawRoundedPanel(
                ctx,
                cancelX,
                cancelY,
                cancelW,
                cancelH,
                6,
                "#1e293b",
                "#94a3b8",
                1.5
            );
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillStyle = "#f8fafc";
            ctx.font = "bold 12px sans-serif";
            ctx.fillText("Cancelar", cancelX + cancelW / 2, cancelY + cancelH / 2);
        }
    }

    ctx.restore();
}

function areStringArraysEqual(
    first: readonly string[],
    second: readonly string[]
): boolean {
    if (first.length !== second.length) {
        return false;
    }
    for (let i = 0; i < first.length; i += 1) {
        if (first[i] !== second[i]) {
            return false;
        }
    }
    return true;
}

export function drawCanvasControls(
    ctx: CanvasRenderingContext2D,
    _renderer: Engine["renderer"],
    assets: AssetLoader,
    width: number,
    height: number,
    state: BattleRenderState
): void {
    const layoutArena = getArenaLayout(width, height);
    const arenaHeight = readFiniteNumber(layoutArena.arenaHeight, 0);
    const hudHeight = readFiniteNumber(layoutArena.hudHeight, 0);
    const moves = Array.isArray(state.moves) ? state.moves : [];
    const rawSelectedIndex = readFiniteNumber(state.selectedMoveIndex, 0);
    const selectedMoveIndex = rawSelectedIndex >= 0 ? rawSelectedIndex : 0;
    const phase = state.phase;
    const isGuest = Boolean(state.isGuestControl);
    const layout = getBattleCanvasControlLayout(width, height, moves.length, phase);

    if (isGuest) {
        drawRoundedPanel(
            ctx,
            0,
            arenaHeight,
            width,
            hudHeight,
            0,
            "#082f49",
            "#22d3ee",
            2
        );
        drawRoundedPanel(
            ctx,
            width - 104,
            arenaHeight + 8,
            88,
            20,
            4,
            "#0e7490",
            "#67e8f9",
            1
        );
        ctx.save();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#ecfeff";
        ctx.font = "bold 10px sans-serif";
        ctx.fillText("JOGADOR 2", width - 60, arenaHeight + 18);
        ctx.restore();
    }

    const statusMessage = readNonEmptyString(state.statusMessage, "");
    const maxStatusWidth = Math.max(0, width - (isGuest ? 128 : 32));
    ctx.save();
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isGuest ? "#cffafe" : "#f8fafc";
    ctx.font = "bold 16px sans-serif";
    ctx.fillText(
        truncateCanvasText(ctx, statusMessage, maxStatusWidth),
        16,
        arenaHeight + 18
    );
    ctx.restore();

    if (Boolean(state.controlsLocked)) {
        ctx.save();
        ctx.fillStyle = "rgba(2, 6, 23, 0.65)";
        ctx.fillRect(0, arenaHeight + 28, width, Math.max(0, hudHeight - 28));
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#cbd5e1";
        ctx.font = "bold 15px sans-serif";
        ctx.fillText(
            "A aguardar a ação do outro jogador...",
            width / 2,
            arenaHeight + 68
        );
        ctx.restore();
        return;
    }

    const moveRects = Array.isArray(layout.moveRects) ? layout.moveRects : [];
    const targetOptions = Array.isArray(state.targetOptions)
        ? state.targetOptions
        : [];

    if (phase === "targeting" && targetOptions.length > 0) {
        for (let index = 0; index < targetOptions.length; index += 1) {
            if (index >= moveRects.length) {
                break;
            }
            const target = targetOptions[index];
            const rect = moveRects[index];
            const rectX = readFiniteNumber(rect.x, 0);
            const rectY = readFiniteNumber(rect.y, 0);
            const rectW = readFiniteNumber(rect.width, 0);
            const rectH = readFiniteNumber(rect.height, 0);
            const targetSide = readNonEmptyString(target.side, "enemy");
            const targetPartyIndex = Math.max(
                0,
                readFiniteNumber(target.partyIndex, 0)
            );
            const targetName = readNonEmptyString(target.name, "");
            const selected = index === selectedMoveIndex;

            let rectFill = "#0f172a";
            if (selected) {
                rectFill = "#713f12";
            }

            let rectStroke = isGuest ? "#22d3ee" : "#64748b";
            if (selected) {
                rectStroke = "#fbbf24";
            }

            drawRoundedPanel(
                ctx,
                rectX,
                rectY,
                rectW,
                rectH,
                6,
                rectFill,
                rectStroke,
                selected ? 2 : 1
            );

            const targetImage = assets.getImage(`${targetSide}_${targetPartyIndex}`);
            if (isHtmlImageElement(targetImage)) {
                ctx.drawImage(
                    targetImage,
                    rectX + 30 - 21,
                    rectY + rectH / 2 - 21,
                    42,
                    42
                );
            }

            ctx.save();
            ctx.textAlign = "left";
            ctx.textBaseline = "top";
            ctx.fillStyle = targetSide === "player" ? "#7dd3fc" : "#fda4af";
            ctx.font = "bold 10px sans-serif";
            ctx.fillText(
                targetSide === "player" ? "ALIADO" : "OPONENTE",
                rectX + 58,
                rectY + 8
            );
            ctx.fillStyle = "#f8fafc";
            ctx.font = "bold 14px sans-serif";
            ctx.fillText(
                truncateCanvasText(ctx, targetName, Math.max(0, rectW - 70)),
                rectX + 58,
                rectY + 24
            );
            ctx.restore();
        }
    } else if (phase === "choosing" && moves.length > 0) {
        const moveTargetTypes = Array.isArray(state.moveTargetTypes)
            ? state.moveTargetTypes
            : [];
        const enemyTypes =
            isRecord(state.enemy) &&
                hasOwn(state.enemy as unknown as Record<string, unknown>, "types") &&
                Array.isArray(state.enemy.types)
                ? state.enemy.types
                : [];
        const primaryTargetTypes =
            moveTargetTypes.length > 0 ? moveTargetTypes : enemyTypes;
        const secondaryTargetTypes = Array.isArray(state.moveTargetTypesSecond)
            ? state.moveTargetTypesSecond
            : [];
        const hasDifferentDoubleTargets =
            secondaryTargetTypes.length > 0 &&
            !areStringArraysEqual(primaryTargetTypes, secondaryTargetTypes);

        for (let index = 0; index < moveRects.length; index += 1) {
            if (index >= moves.length) {
                break;
            }
            const rect = moveRects[index];
            const move = moves[index];
            const rectX = readFiniteNumber(rect.x, 0);
            const rectY = readFiniteNumber(rect.y, 0);
            const rectW = readFiniteNumber(rect.width, 0);
            const rectH = readFiniteNumber(rect.height, 0);
            const moveName = readNonEmptyString(move.name, "");
            const moveType = readNonEmptyString(move.type, "normal");
            const moveCategory = readNonEmptyString(move.category, "physical");
            const movePower = readFiniteNumber(move.power, 0);
            const moveDisabled = Boolean(move.disabled);
            const selected = index === selectedMoveIndex;
            const theme = getMoveCanvasTheme(
                moveType as BattleRenderState["moves"][number]["type"]
            );

            ctx.save();
            if (moveDisabled) {
                ctx.globalAlpha = 0.4;
            }

            let borderColor = theme.border;
            if (isGuest && selected) {
                borderColor = "#67e8f9";
            }

            drawRoundedPanel(
                ctx,
                rectX,
                rectY,
                rectW,
                rectH,
                6,
                selected ? theme.selectedBackground : theme.background,
                borderColor,
                selected ? 2 : isGuest ? 1.5 : 1
            );

            const cardPadX = 12;
            const titleY = rectY + 11;
            const badgeY = rectY + 20;
            const badgeH = 13;
            const badgeCenterY = badgeY + badgeH / 2;
            const descY = rectY + rectH - 9;

            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillStyle = "#f8fafc";
            ctx.font = "bold 13px sans-serif";
            ctx.fillText(
                truncateCanvasText(ctx, moveName, Math.max(0, rectW - 92)),
                rectX + cardPadX,
                titleY
            );

            ctx.fillStyle = "#e2e8f0";
            ctx.font = "bold 11px sans-serif";
            ctx.textAlign = "right";
            ctx.fillText(
                moveCategory === "status" ? "STATUS" : `PWR ${movePower}`,
                rectX + rectW - cardPadX,
                titleY
            );

            ctx.textAlign = "left";
            ctx.font = "bold 10px sans-serif";
            const typeLabel = moveType.toUpperCase();
            const typeBadgeWidth = Math.ceil(ctx.measureText(typeLabel).width) + 10;
            drawRoundedPanel(
                ctx,
                rectX + cardPadX,
                badgeY,
                typeBadgeWidth,
                badgeH,
                3,
                theme.badgeBackground,
                theme.border,
                0.8
            );
            ctx.fillStyle = theme.badgeColor;
            ctx.textBaseline = "middle";
            ctx.fillText(typeLabel, rectX + cardPadX + 5, badgeCenterY);

            const effectiveness =
                moveCategory === "status" || hasDifferentDoubleTargets
                    ? null
                    : getEffectivenessBadge(
                        getMoveEffectiveness(
                            moveType as BattleRenderState["moves"][number]["type"],
                            primaryTargetTypes as BattleRenderState["moves"][number]["type"][]
                        )
                    );

            if (effectiveness !== null && isRecord(effectiveness)) {
                const badgeText = readNonEmptyString(effectiveness.label, "");
                if (badgeText.length > 0) {
                    const badgeWidth = Math.min(
                        Math.max(0, rectW - typeBadgeWidth - 30),
                        Math.ceil(ctx.measureText(badgeText).width) + 10
                    );
                    const badgeX = rectX + cardPadX + typeBadgeWidth + 6;

                    let badgeBg = "#854d0e";
                    let badgeBorder = "#fbbf24";
                    if (badgeText.indexOf("SUPER") === 0) {
                        badgeBg = "#166534";
                        badgeBorder = "#4ade80";
                    } else if (badgeText.indexOf("SEM") === 0) {
                        badgeBg = "#475569";
                        badgeBorder = "#94a3b8";
                    }

                    drawRoundedPanel(
                        ctx,
                        badgeX,
                        badgeY,
                        badgeWidth,
                        badgeH,
                        3,
                        badgeBg,
                        badgeBorder,
                        0.8
                    );
                    ctx.fillStyle = "#f8fafc";
                    ctx.font = "bold 8px sans-serif";
                    ctx.fillText(
                        truncateCanvasText(ctx, badgeText, Math.max(0, badgeWidth - 6)),
                        badgeX + 4,
                        badgeCenterY
                    );
                }
            }

            ctx.fillStyle = "#cbd5e1";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.font = "10px sans-serif";
            const description = readNonEmptyString(
                move.description,
                "Golpe sem descrição disponível."
            );
            const wrappedLines = wrapCanvasText(
                ctx,
                description,
                Math.max(0, rectW - cardPadX * 2),
                1
            );
            if (Array.isArray(wrappedLines)) {
                for (let lineIndex = 0; lineIndex < wrappedLines.length; lineIndex += 1) {
                    ctx.fillText(
                        wrappedLines[lineIndex],
                        rectX + cardPadX,
                        descY + lineIndex * 10
                    );
                }
            }

            ctx.restore();
        }
    } else if (phase === "switching") {
        ctx.save();
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#fbbf24";
        ctx.font = "bold 15px sans-serif";
        ctx.fillText(
            "Escolha um Pokémon vivo no botão Trocar.",
            16,
            arenaHeight + 76
        );
        ctx.restore();
    } else if (phase === "executing") {
        ctx.save();
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#94a3b8";
        ctx.font = "bold 15px sans-serif";
        ctx.fillText("Batalha em andamento...", 16, arenaHeight + 76);
        ctx.restore();
    }

    const switchRect = isRecord(layout.switchRect) ? layout.switchRect : null;
    if (switchRect !== null) {
        const switchX = readFiniteNumber(switchRect.x, 0);
        const switchY = readFiniteNumber(switchRect.y, 0);
        const switchW = readFiniteNumber(switchRect.width, 0);
        const switchH = readFiniteNumber(switchRect.height, 0);
        if (switchW > 0 && switchH > 0) {
            let switchFill = isGuest ? "#155e75" : "#0c4a6e";
            let switchStroke = isGuest ? "#22d3ee" : "#38bdf8";
            if (phase === "switching") {
                switchFill = "#78350f";
                switchStroke = "#fbbf24";
            }

            drawRoundedPanel(
                ctx,
                switchX,
                switchY,
                switchW,
                switchH,
                8,
                switchFill,
                switchStroke,
                2
            );
            ctx.save();
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            if (phase === "switching") {
                ctx.fillStyle = "#fef3c7";
                ctx.font = "bold 13px sans-serif";
                ctx.fillText(
                    "ESCOLHER",
                    switchX + switchW / 2,
                    switchY + switchH / 2 - 8
                );
                ctx.fillText(
                    "TROCA",
                    switchX + switchW / 2,
                    switchY + switchH / 2 + 9
                );
            } else {
                ctx.fillStyle = isGuest ? "#ecfeff" : "#e0f2fe";
                ctx.font = "bold 15px sans-serif";
                ctx.fillText("TROCAR", switchX + switchW / 2, switchY + switchH / 2);
            }
            ctx.restore();
        }
    }

    const restartRect = isRecord(layout.restartRect) ? layout.restartRect : null;
    if (restartRect !== null) {
        const restartX = readFiniteNumber(restartRect.x, 0);
        const restartY = readFiniteNumber(restartRect.y, 0);
        const restartW = readFiniteNumber(restartRect.width, 0);
        const restartH = readFiniteNumber(restartRect.height, 0);
        if (restartW > 0 && restartH > 0) {
            drawRoundedPanel(
                ctx,
                restartX,
                restartY,
                restartW,
                restartH,
                8,
                "#14532d",
                "#4ade80",
                2
            );
            ctx.save();
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillStyle = "#dcfce7";
            ctx.font = "bold 13px sans-serif";
            ctx.fillText(
                "JOGAR",
                restartX + restartW / 2,
                restartY + restartH / 2 - 8
            );
            ctx.font = "bold 11px sans-serif";
            ctx.fillText(
                "NOVAMENTE",
                restartX + restartW / 2,
                restartY + restartH / 2 + 8
            );
            ctx.restore();
        }
    }
}

export function drawTurnIndicator(
    ctx: CanvasRenderingContext2D,
    width: number,
    currentTurn: number
): void {
    if (currentTurn <= 0) return;

    const boxWidth = 100;
    const boxHeight = 32;

    const x = (width - boxWidth) / 2;
    const y = 12;

    ctx.save();

    // Fundo da caixa.
    ctx.fillStyle = "#0f172a";
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    ctx.roundRect(x, y, boxWidth, boxHeight, 6);
    ctx.fill();
    ctx.stroke();

    // Texto do turno.
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 14px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillText(
        `Turno ${currentTurn}`,
        x + boxWidth / 2,
        y + boxHeight / 2
    );

    ctx.restore();
}

export function drawTerrainIndicator(
    ctx: CanvasRenderingContext2D,
    width: number,
    terrain: BattleTerrain,
    remainingTurns: number,
    totalTurns: number = 5
): void {
    if (terrain === "none") return;

    const style = TERRAIN_HUD_STYLES[terrain];

    const boxWidth = 160;
    const boxHeight = 48;

    const x = width / 2 + 60;
    const y = 12;

    ctx.save();

    // Fundo da caixa.
    ctx.fillStyle = style.background;
    ctx.strokeStyle = style.border;
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    ctx.roundRect(x, y, boxWidth, boxHeight, 6);
    ctx.fill();
    ctx.stroke();

    // Nome do terreno.
    ctx.fillStyle = style.text;
    ctx.font = "bold 13px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillText(
        style.name,
        x + boxWidth / 2,
        y + 12
    );

    // Quantidade de turnos restantes.
    ctx.font = "11px Arial";

    const turnLabel = remainingTurns === 1
        ? "1 turno restante"
        : `${remainingTurns} turnos restantes`;

    ctx.fillText(
        turnLabel,
        x + boxWidth / 2,
        y + 27
    );

    // Barra segmentada de duração.
    const padding = 10;
    const gap = 3;
    const segmentHeight = 4;

    const segmentWidth =
        (boxWidth - padding * 2 -
            gap * (totalTurns - 1)) / totalTurns;

    for (let i = 0; i < totalTurns; i++) {
        const segmentX =
            x + padding + i * (segmentWidth + gap);

        ctx.fillStyle = i < remainingTurns
            ? style.border
            : "rgba(255, 255, 255, 0.12)";

        ctx.beginPath();

        ctx.roundRect(
            segmentX,
            y + 38,
            segmentWidth,
            segmentHeight,
            2
        );

        ctx.fill();
    }

    ctx.restore();
}