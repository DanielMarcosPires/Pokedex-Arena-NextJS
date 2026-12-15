"use client";

import { toFrontSpriteUrl } from "./types";

export interface BattlePerspectiveSlotProps {
    side: "opponent" | "player";
    spriteUrl: string;
    label: string;
}

export function BattlePerspectiveSlot({ side, spriteUrl, label }: BattlePerspectiveSlotProps) {
    const resolvedSprite = side === "opponent" ? toFrontSpriteUrl(spriteUrl) : spriteUrl;
    const fallbackLabel = side === "opponent" ? "Oponente" : "Jogador";
    const resolvedLabel = label.trim().length > 0 ? label : fallbackLabel;
    const resolvedAlt = label.trim().length > 0 ? label : side;

    return (
        <section
            data-perspective-side={side}
            aria-label={resolvedLabel}
            className="flex flex-col gap-2"
        >
            {resolvedSprite.length > 0 ? (
                <img
                    src={resolvedSprite}
                    alt={resolvedAlt}
                    className="h-14 w-14 object-contain"
                />
            ) : null}
            <span className="sr-only">{resolvedLabel}</span>
        </section>
    );
}