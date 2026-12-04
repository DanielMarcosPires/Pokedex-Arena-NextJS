"use client";

import type { ReactNode } from "react";
import { toFrontSpriteUrl } from "./types";
import { useBattlefield } from "./BattlefieldContext";

export interface BattlePerspectiveSlotProps {
    side: "opponent" | "player";
    spriteUrl: string;
    label: string;
    className: string;
    children?: ReactNode;
}

export function resolvePerspectiveSprite(
    spriteUrl: string,
    side: "opponent" | "player",
    perspective: "owner" | "guest"
): string {
    if (spriteUrl.trim().length === 0) return "";

    const wantsFront =
        side === "opponent" ? perspective === "owner" : perspective === "guest";

    return wantsFront ? toFrontSpriteUrl(spriteUrl) : spriteUrl;
}

export function BattlePerspectiveSlot({
    side,
    spriteUrl,
    label,
    className = "",
    children = <></>,
}: BattlePerspectiveSlotProps) {
    const { perspective } = useBattlefield();
    const resolvedSprite = resolvePerspectiveSprite(spriteUrl, side, perspective);
    const fallbackLabel = side === "opponent" ? "Oponente" : "Jogador";
    const resolvedLabel = label.trim().length > 0 ? label : fallbackLabel;
    const resolvedAlt = label.trim().length > 0 ? label : side;

    return (
        <section
            data-perspective-side={side}
            aria-label={resolvedLabel}
            className={`flex flex-col gap-2 ${className}`}
        >
            {resolvedSprite.length > 0 ? (
                <img
                    src={resolvedSprite}
                    alt={resolvedAlt}
                    className="h-14 w-14 object-contain"
                />
            ) : null}
            {children}
        </section>
    );
}