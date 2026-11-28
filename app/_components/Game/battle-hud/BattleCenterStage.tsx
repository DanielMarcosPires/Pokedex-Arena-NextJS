"use client";

import type { RefObject } from "react";
import type { HudState } from "./types";
import { MoveSelector } from "./MoveSelector";
import { StatStageBadges } from "./StatStageBadges";
import type { PartySlotState } from "./PartyPokeballs";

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
        <div className={`flex min-w-0 flex-col justify-between gap-3 ${className}`}>
            <div className="relative overflow-hidden rounded border border-slate-700 bg-slate-900">
                <canvas ref={canvasRef} width={800} height={480} className="block w-full" />
                {loading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-slate-950/75 text-sm text-slate-200">
                        A carregar dados da PokéAPI...
                    </div>
                )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-800 bg-slate-900/75 px-3.5 py-2">
                <p className="text-xs font-medium text-slate-200 sm:text-sm">
                    {hud.message || "Pronto para a batalha."}
                </p>
                <StatStageBadges statStages={hud.playerStatStages} />
            </div>

            <section
                aria-label="Seleção de golpes"
                className="flex flex-col gap-3 rounded border border-slate-800 bg-slate-900/90 p-4 sm:flex-row sm:items-stretch sm:justify-between"
            >
                <div className="min-w-0 flex-1">
                    <MoveSelector
                        moves={hud.moves}
                        selectedMoveIndex={hud.selectedMoveIndex}
                        enemyTypes={hud.enemyTypes}
                        disabled={hud.phase !== "choosing"}
                        onSelectMove={onSelectMove}
                    />
                </div>

                <div className="flex shrink-0 flex-col justify-center gap-3 sm:w-52">
                    {onOpenSwitchModal && (
                        <button
                            type="button"
                            disabled={!canSwitch}
                            onClick={onOpenSwitchModal}
                            className={`min-h-16 w-full rounded-lg border px-5 py-3.5 text-base font-bold transition ${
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
                            className="min-h-16 w-full rounded-lg border border-emerald-400/70 bg-emerald-600/25 px-5 py-3.5 text-base font-bold text-emerald-100 transition hover:border-emerald-300 hover:bg-emerald-600/35"
                        >
                            Jogar novamente
                        </button>
                    )}
                </div>
            </section>
        </div>
    );
}