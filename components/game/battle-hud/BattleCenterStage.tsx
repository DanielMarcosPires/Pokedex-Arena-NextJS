"use client";

import type { PointerEventHandler, RefObject } from "react";

export type ActiveStatusCondition = "poison" | "bad-poison" | "sleep" | "none" | null | undefined;

export function ActivePokemonStatusBadge({ status }: { status: ActiveStatusCondition }) {
    if (!status || status === "none") return null;

    if (status === "poison" || status === "bad-poison") {
        const isToxic = status === "bad-poison";
        return (
            <span
                title={isToxic ? "Gravemente envenenado" : "Envenenado"}
                className="ml-2 inline-flex shrink-0 items-center rounded border border-purple-300/40 bg-purple-600/90 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-purple-50"
            >
                {isToxic ? "TOX" : "PSN"}
            </span>
        );
    }

    if (status === "sleep") {
        return (
            <span
                title="Dormindo"
                className="ml-2 inline-flex shrink-0 items-center rounded border border-slate-300/40 bg-slate-600/90 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-100"
            >
                SLP
            </span>
        );
    }

    return null;
}

interface BattleCenterStageProps {
    canvasRef: RefObject<HTMLCanvasElement | null>;
    loading: boolean;
    loadingMessage?: string;
    onPointerDown?: PointerEventHandler<HTMLCanvasElement>;
    className?: string;
}

export function BattleCenterStage({
    canvasRef,
    loading,
    loadingMessage = "A carregar dados da PokéAPI...",
    onPointerDown,
    className = "",
}: BattleCenterStageProps) {
    return (
        <div className={`flex min-w-0 flex-col ${className}`}>
            <div className="relative flex h-[calc(100dvh-5.5rem)] min-h-[420px] w-full items-center justify-center overflow-hidden rounded border border-slate-700 bg-slate-900">
                <canvas
                    ref={canvasRef}
                    width={800}
                    height={480}
                    onPointerDown={onPointerDown}
                    className="block h-full w-full touch-manipulation cursor-pointer object-contain"
                />
                {loading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-slate-950/75 text-sm text-slate-200">
                        {loadingMessage}
                    </div>
                )}
            </div>
        </div>
    );
}