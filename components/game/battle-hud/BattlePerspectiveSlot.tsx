"use client";

import type { ReactNode } from "react";
import { toFrontSpriteUrl } from "./types";
import { useBattlefield } from "./BattlefieldContext";

export interface BattlePerspectiveSlotProps {
    side: "opponent" | "player";
    spriteUrl?: string;
    label?: string;
    className?: string;
    children?: ReactNode;
}

export function resolvePerspectiveSprite(
    spriteUrl: string | undefined,
    side: "opponent" | "player",
    perspective: "owner" | "guest"
): string {
    if (!spriteUrl) return "";

    // No ponto de vista do jogador local/dono, o lado próprio tende a usar back e o rival front.
    // Quando a perspectiva muda para o convidado ou o lado é oponente, ajusta o sentido.
    const wantsFront =
        side === "opponent" ? perspective === "owner" : perspective === "guest";

    return wantsFront ? toFrontSpriteUrl(spriteUrl) : spriteUrl;
}

export function BattlePerspectiveSlot({
    side,
    spriteUrl,
    label,
    className = "",
    children,
}: BattlePerspectiveSlotProps) {
    const { perspective } = useBattlefield();
    const resolvedSprite = resolvePerspectiveSprite(spriteUrl, side, perspective);

    return (
        <section
            data-perspective-side={side}
            aria-label={label ?? (side === "opponent" ? "Oponente" : "Jogador")}
            className={`flex flex-col gap-2 ${className}`}
        >
            {resolvedSprite && (
                <img
                    src={resolvedSprite}
                    alt={label ?? side}
                    className="h-14 w-14 object-contain"
                />
            )}
            {children}
        </section>
    );
}