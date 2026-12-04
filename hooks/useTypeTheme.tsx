"use client";

import { CSSProperties, useMemo } from "react";
import { DEFAULT_STYLE, TYPE_STYLES } from "@/styles/type_styles";

type TypeStyleEntry = typeof DEFAULT_STYLE;

export interface UseTypeThemeOptions {
    primaryType?: string;
    secondaryType?: string;
    gradientOpacity?: string;
}

export interface TypeThemeResult {
    primaryType: string;
    secondaryType: string;
    hasSecondaryType: boolean;
    primary: TypeStyleEntry;
    secondary: TypeStyleEntry;
    cardClassName: string;
    surfaceStyle: CSSProperties;
    pageStyle: CSSProperties;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readNonEmptyString(value: unknown, fallback: string): string {
    if (typeof value !== "string") {
        return fallback;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : fallback;
}

type HexColor = TypeStyleEntry["gradientHex"];

function readHexColor(value: unknown, fallback: HexColor): HexColor {
    if (typeof value !== "string") {
        return fallback;
    }
    const clean = value.trim();
    if (clean.length === 0) {
        return fallback;
    }
    const withHash = clean.startsWith("#") ? clean : `#${clean}`;
    return withHash as HexColor;
}

function toTypeStyleEntry(
    candidate: unknown,
    fallback: TypeStyleEntry
): TypeStyleEntry {
    if (!isRecord(candidate)) {
        return {
            badge: fallback.badge,
            cardBg: fallback.cardBg,
            gradientHex: fallback.gradientHex,
        };
    }

    return {
        badge: readNonEmptyString(candidate.badge, fallback.badge),
        cardBg: readNonEmptyString(candidate.cardBg, fallback.cardBg),
        gradientHex: readHexColor(candidate.gradientHex, fallback.gradientHex),
    };
}

function resolveTypeStyle(
    rawType: unknown,
    fallbackKey: string
): {
    normalized: string;
    style: TypeStyleEntry;
} {
    const clean =
        typeof rawType === "string" ? rawType.trim().toLowerCase() : "";
    const effective = clean.length > 0 ? clean : fallbackKey;

    const stylesRecord = TYPE_STYLES as unknown as Record<string, unknown>;
    if (isRecord(stylesRecord)) {
        const keys = Object.keys(stylesRecord);
        for (let i = 0; i < keys.length; i += 1) {
            const key = keys[i];
            if (key.toLowerCase() === effective) {
                const candidate = stylesRecord[key];
                if (isRecord(candidate)) {
                    return {
                        normalized: effective,
                        style: toTypeStyleEntry(candidate, DEFAULT_STYLE),
                    };
                }
            }
        }
    }

    return {
        normalized: effective,
        style: toTypeStyleEntry(DEFAULT_STYLE, DEFAULT_STYLE),
    };
}

function resolveOpacity(rawOpacity: unknown): string {
    if (typeof rawOpacity !== "string") {
        return "33";
    }
    const clean = rawOpacity.trim();
    return clean.length > 0 ? clean : "33";
}

export function useTypeTheme(
    options: UseTypeThemeOptions = {
        primaryType: "normal",
        secondaryType: "",
        gradientOpacity: "33",
    }
): TypeThemeResult {
    const rawPrimary = isRecord(options) ? options.primaryType : "normal";
    const rawSecondary = isRecord(options) ? options.secondaryType : "";
    const rawOpacity = isRecord(options) ? options.gradientOpacity : "33";

    return useMemo(() => {
        const primaryResolved = resolveTypeStyle(rawPrimary, "normal");
        const cleanSecondaryInput =
            typeof rawSecondary === "string"
                ? rawSecondary.trim().toLowerCase()
                : "";
        const hasSecondaryType = cleanSecondaryInput.length > 0;
        const secondaryResolved = hasSecondaryType
            ? resolveTypeStyle(cleanSecondaryInput, "normal")
            : { normalized: "", style: DEFAULT_STYLE };
        const opacity = resolveOpacity(rawOpacity);

        const primaryHex = primaryResolved.style.gradientHex;
        const secondaryHex = secondaryResolved.style.gradientHex;

        const backgroundImage = hasSecondaryType
            ? `linear-gradient(135deg, ${primaryHex}${opacity}, ${secondaryHex}${opacity})`
            : `linear-gradient(135deg, ${primaryHex}${opacity}, transparent)`;

        const pageBackgroundImage = hasSecondaryType
            ? `linear-gradient(160deg, ${primaryHex}26 0%, #09090b 45%, ${secondaryHex}26 100%)`
            : `linear-gradient(160deg, ${primaryHex}26 0%, #09090b 75%)`;

        const boxShadow = hasSecondaryType
            ? `0 12px 32px rgba(0, 0, 0, 0.65), 0 0 24px ${primaryHex}26`
            : `0 12px 32px rgba(0, 0, 0, 0.65), 0 0 20px ${primaryHex}33`;

        const surfaceStyle: CSSProperties = hasSecondaryType
            ? {
                  backgroundImage,
                  boxShadow,
                  borderColor: secondaryHex,
              }
            : {
                  backgroundImage,
                  boxShadow,
              };

        const pageStyle: CSSProperties = {
            backgroundImage: pageBackgroundImage,
        };

        return {
            primaryType: primaryResolved.normalized,
            secondaryType: secondaryResolved.normalized,
            hasSecondaryType,
            primary: primaryResolved.style,
            secondary: secondaryResolved.style,
            cardClassName: primaryResolved.style.cardBg,
            surfaceStyle,
            pageStyle,
        };
    }, [rawPrimary, rawSecondary, rawOpacity]);
}