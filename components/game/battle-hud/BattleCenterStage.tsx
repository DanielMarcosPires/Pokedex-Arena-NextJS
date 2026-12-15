"use client";

import type { PointerEventHandler, ReactNode, RefObject } from "react";
export {
    ActivePokemonStatusBadge,
    type ActiveStatusCondition,
} from "./ActivePokemonStatusBadge";

interface BattleCenterStageProps {
    canvasRef: RefObject<HTMLCanvasElement | null>;
    loading: boolean;
    onPointerDown?: PointerEventHandler<HTMLCanvasElement>;
    children: ReactNode;
    overlay?: ReactNode;
}

export function BattleCenterStage({
    canvasRef,
    loading,
    onPointerDown,
    children,
    overlay,
}: BattleCenterStageProps) {
    return (
        <div className="flex min-w-0 flex-col gap-3">
            <p className="battle-rotate-hint" role="status">Gire o celular para jogar na horizontal.</p>
            <div className="battle-canvas-frame relative flex w-full items-center justify-center overflow-hidden rounded border border-slate-700 bg-slate-900">
                <canvas
                    ref={canvasRef}
                    width={800}
                    height={480}
                    onPointerDown={onPointerDown}
                    className="block h-full w-full touch-none select-none cursor-pointer object-contain"
                />
                {!loading && overlay}
                {loading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-slate-950/75 text-sm text-slate-200">
                        Carregando batalha...
                    </div>
                )}
            </div>

            {children && (
                <div className="flex flex-col gap-3">{children}</div>
            )}
        </div>
    );
}