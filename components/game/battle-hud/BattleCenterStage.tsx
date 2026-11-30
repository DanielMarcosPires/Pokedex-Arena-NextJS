"use client";

import type { RefObject } from "react";
import type { HudState } from "./types";
import { MoveSelector } from "./MoveSelector";
import { StatStageBadges } from "./StatStageBadges";
import type { PartySlotState } from "./PartyPokeballs";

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
    hud: HudState;
    playerPokeballs?: PartySlotState[];
    enemyPokeballs?: PartySlotState[];
    canSwitch?: boolean;
    isSwitching?: boolean;
    onOpenSwitchModal?: () => void;
    onSelectMove: (index: number) => void;
    onRestart: () => void;
    className?: string;
}

export function BattleCenterStage({
    canvasRef,
    loading,
    hud,
    canSwitch = false,
    isSwitching = false,
    onOpenSwitchModal,
    onSelectMove,
    onRestart,
    className = "",
}: BattleCenterStageProps) {
    return (
        <div
            className={`flex min-w-0 flex-col gap-2 sm:grid sm:h-[calc(100dvh-5.5rem)] ${className}`}
        >
            {/* Arena */}
            <div className="relative flex min-h-0 items-center justify-center overflow-hidden rounded border border-slate-700 bg-slate-900">
                <canvas
                    ref={canvasRef}
                    width={800}
                    height={480}
                    className="block h-auto max-h-[44dvh] w-full object-contain sm:h-full sm:max-h-full"
                />
                {loading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-slate-950/75 text-sm text-slate-200">
                        A carregar dados da PokéAPI...
                    </div>
                )}
            </div>

            {/* Painel de toque: Mensagem + Golpes + Ações */}
            <div className="flex min-h-0 flex-col justify-between gap-2 sm:overflow-hidden">
                <div className="flex shrink-0 items-center justify-between gap-2 rounded border border-slate-800 bg-slate-900/90 px-3 py-1.5">
                    <p className="line-clamp-2 text-xs font-medium text-slate-100 sm:text-sm">
                        {hud.message || "Pronto para a batalha."}
                    </p>
                    <StatStageBadges statStages={hud.playerStatStages} />
                </div>

                <section
                    aria-label="Seleção de golpes"
                    className="flex min-h-0 flex-1 flex-col gap-2 rounded border border-slate-800 bg-slate-900/95 p-2 sm:p-2.5 sm:overflow-hidden"
                >
                    <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain pr-0.5">
                        <MoveSelector
                            moves={hud.moves}
                            selectedMoveIndex={hud.selectedMoveIndex}
                            enemyTypes={hud.enemyTypes}
                            disabled={hud.phase !== "choosing"}
                            onSelectMove={onSelectMove}
                        />
                    </div>

                    <div className="flex shrink-0 flex-row gap-2">
                        {onOpenSwitchModal && (
                            <button
                                type="button"
                                disabled={!canSwitch}
                                onClick={onOpenSwitchModal}
                                className={`min-h-12 flex-1 touch-manipulation select-none rounded-lg border px-4 py-2.5 text-sm font-bold transition active:scale-[0.98] ${
                                    isSwitching
                                        ? "animate-pulse border-amber-400 bg-amber-500/25 text-amber-100 hover:bg-amber-500/35"
                                        : "border-sky-400/60 bg-sky-600/25 text-sky-100 hover:border-sky-300 hover:bg-sky-600/35"
                                } disabled:cursor-not-allowed disabled:opacity-40`}
                            >
                                {isSwitching ? "Escolher Troca" : "Trocar"}
                            </button>
                        )}

                        {hud.phase === "finished" && (
                            <button
                                type="button"
                                onClick={onRestart}
                                className="min-h-12 flex-1 touch-manipulation select-none rounded-lg border border-emerald-400/70 bg-emerald-600/25 px-4 py-2.5 text-sm font-bold text-emerald-100 transition hover:border-emerald-300 hover:bg-emerald-600/35 active:scale-[0.98]"
                            >
                                Jogar novamente
                            </button>
                        )}
                    </div>
                </section>
            </div>
        </div>
    );
}