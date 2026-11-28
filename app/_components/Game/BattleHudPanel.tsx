"use client";

import { useEffect, useState } from "react";
import type { HudState } from "./battle-hud/types";
import { MoveSelector } from "./battle-hud/MoveSelector";
import { MoveSelectorGrid } from "./battle-hud/MoveSelectorGrid";
import { PartySwitcherGrid } from "./battle-hud/PartySwitcherGrid";
import { StatStageBadges } from "./battle-hud/StatStageBadges";

interface BattleHudPanelProps {
    hud: HudState;
    onSelectMove: (index: number) => void;
    onSwitchPokemon: (slotIndex: number) => void;
}

export function BattleHudPanel({
    hud,
    onSelectMove,
    onSwitchPokemon,
}: BattleHudPanelProps) {
    const [activeTab, setActiveTab] = useState<"moves" | "party">("moves");

    useEffect(() => {
        if (hud.phase === "switching") {
            setActiveTab("party");
        } else if (hud.phase === "choosing") {
            setActiveTab("moves");
        }
    }, [hud.phase]);

    const isForcedSwitch = hud.phase === "switching";
    const canSwitch = hud.phase === "choosing" || hud.phase === "switching";
    const aliveCount = hud.playerParty.filter((p) => !p.fainted).length;

    return (
        <div className="space-y-2.5 rounded-xl border border-slate-700 bg-slate-900/95 p-3 text-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-slate-100">{hud.message}</p>
                <StatStageBadges statStages={hud.playerStatStages} />
            </div>

            <div className="flex items-center gap-2">
                <button
                    type="button"
                    disabled={isForcedSwitch || hud.phase === "executing"}
                    onClick={() => setActiveTab("moves")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        activeTab === "moves"
                            ? "bg-sky-500 text-slate-950"
                            : "bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-40"
                    }`}
                >
                    Golpes
                </button>

                <button
                    type="button"
                    disabled={hud.phase === "executing" || hud.phase === "finished"}
                    onClick={() => setActiveTab("party")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        activeTab === "party"
                            ? "bg-amber-400 text-slate-950"
                            : "bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-40"
                    }`}
                >
                    Equipe ({aliveCount}/{hud.playerParty.length})
                </button>
            </div>

            {activeTab === "moves" && !isForcedSwitch ? (
                <MoveSelectorGrid
                    moves={hud.moves}
                    selectedMoveIndex={hud.selectedMoveIndex}
                    disabled={hud.phase !== "choosing"}
                    onSelectMove={onSelectMove}
                />
            ) : (
                <PartySwitcherGrid
                    party={hud.playerParty}
                    canSwitch={canSwitch}
                    onSwitchPokemon={onSwitchPokemon}
                />
            )}
        </div>
    );
}