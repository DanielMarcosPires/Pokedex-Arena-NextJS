"use client";

import type { PointerEventHandler, RefObject } from "react";
import type { HudState } from "../battle-hud/types";
import { BattleCenterStage } from "../battle-hud/BattleCenterStage";
import { BattlePerspectiveSlot } from "../battle-hud/BattlePerspectiveSlot";

export interface BattleRoomActions {
    onLeave: () => void;
    error: string;
    retry?: () => void;
}

interface BattleArenaStageProps {
    canvasRef: RefObject<HTMLCanvasElement | null>;
    hud: Pick<HudState, "playerParty" | "playerActiveIndexes" | "enemyParty" | "enemyActiveIndexes" | "phase" | "winnerSide">;
    towerTitle?: string;
    room?: BattleRoomActions;
    loading: boolean;
    onBack: () => void;
    onPointerDown?: PointerEventHandler<HTMLCanvasElement>;
}

function featuredMember(party: HudState["playerParty"], indexes: number[]) {
    const active = indexes.map(index => party.find(member => member.index === index));
    return active.find(member => member && !member.fainted) ?? active[0] ?? party[0];
}

// Both controllers supply the field from the local player's perspective.
export function BattleArenaStage({
    canvasRef, hud, towerTitle, room, loading, onBack, onPointerDown,
}: BattleArenaStageProps) {
    const player = featuredMember(hud.playerParty, hud.playerActiveIndexes);
    const opponent = featuredMember(hud.enemyParty, hud.enemyActiveIndexes);
    const title = room ? "Batalha online" : towerTitle?.trim();
    const showReturnButton = Boolean(room) && hud.phase === "finished";
    const accent = hud.winnerSide === "enemy"
        ? "border-red-400 hover:bg-red-950"
        : "border-sky-400 hover:bg-sky-950";

    return (
        <div className="battle-mobile-stage w-full min-w-0 space-y-3 px-2 py-2 sm:px-6">
            <div className="battle-toolbar flex flex-wrap items-center justify-between gap-2">
                <span className={room ? "text-sm font-bold text-emerald-300" : "text-sm font-bold text-violet-300"}>
                    {title}
                </span>
            </div>
            {room?.error && (
                <p role="alert" className="rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-sm text-red-200">
                    {room.error}
                </p>
            )}
            {room?.retry && (
                <button type="button" onClick={room.retry} className="rounded bg-slate-700 p-2">
                    Tentar enviar novamente
                </button>
            )}
            <BattleCenterStage
                canvasRef={canvasRef}
                loading={loading}
                onPointerDown={onPointerDown}
                overlay={showReturnButton && (
                    <button
                        type="button"
                        onClick={onBack}
                        className={`absolute left-1/2 top-[72%] z-10 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-md border bg-slate-900 px-3 py-1 text-xs font-bold text-white transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-white sm:px-5 sm:py-1.5 sm:text-sm ${accent}`}
                    >
                        Voltar à sala
                    </button>
                )}
            >
                <BattlePerspectiveSlot side="opponent" spriteUrl={opponent?.spriteUrl ?? ""} label={opponent?.name ?? ""} />
                <BattlePerspectiveSlot side="player" spriteUrl={player?.spriteUrl ?? ""} label={player?.name ?? ""} />
            </BattleCenterStage>
        </div>
    );
}
