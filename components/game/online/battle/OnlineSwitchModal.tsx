import type { BattleCombatant, PartySlotSummary } from "@/game/battle/BattleStats";
import type { SimulatorRequest } from "@/game/battle/pokemonShowdownSimulator";
import { getHpBarColor } from "./typescript/onlineBattlePartyView";
import { SwitchMemberOption, buildSwitchOptions } from "./typescript/onlineSwitchOptions";

type RequestedSidePokemon = NonNullable<
    NonNullable<SimulatorRequest["side"]>["pokemon"]
>;

interface OnlineSwitchModalProps {
    isOpen: boolean;
    subtitle: string;
    ownParty: BattleCombatant[];
    partyRequests: RequestedSidePokemon;
    activePartyIndexByRequest: ReadonlyMap<number, number>;
    ownPartySummary: PartySlotSummary[];
    activePartyIndexes: ReadonlySet<number>;
    usedSwitchIndexes: readonly number[];
    submitting: boolean;
    canCancel: boolean;
    canPass: boolean;
    currentSlot: number;
    onCancel: () => void;
    onSelectPokemon: (partyIndex: number) => void;
    onPass: (slot: number) => void;
}

function getOptionCardClass(option: SwitchMemberOption): string {
    if (option.isActive) {
        return "border-sky-400/70 bg-sky-950/35";
    }
    if (option.disabled) {
        return "cursor-not-allowed border-slate-800 bg-slate-900/60 opacity-55";
    }
    return "border-slate-700 bg-slate-800/80 hover:border-sky-400 hover:bg-slate-800";
}

function renderOptionBadge(option: SwitchMemberOption) {
    if (option.isActive) {
        return (
            <span className="shrink-0 rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold tracking-wide text-sky-300 uppercase">
                Em campo
            </span>
        );
    }
    if (option.fainted) {
        return (
            <span className="shrink-0 rounded bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold tracking-wide text-rose-300 uppercase">
                Desmaiado
            </span>
        );
    }
    const normalizedStatus = option.status.trim();
    if (normalizedStatus.length > 0 && normalizedStatus !== "none") {
        return (
            <span className="shrink-0 rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold tracking-wide text-amber-200 uppercase">
                {normalizedStatus}
            </span>
        );
    }
    return <></>;
}

export function OnlineSwitchModal({
    isOpen,
    subtitle,
    ownParty,
    partyRequests,
    activePartyIndexByRequest,
    ownPartySummary,
    activePartyIndexes,
    usedSwitchIndexes,
    submitting,
    canCancel,
    canPass,
    currentSlot,
    onCancel,
    onSelectPokemon,
    onPass,
}: OnlineSwitchModalProps) {
    if (!isOpen) return <></>;

    const options = buildSwitchOptions({
        ownParty,
        partyRequests,
        activePartyIndexByRequest,
        ownPartySummary,
        activePartyIndexes,
        usedSwitchIndexes,
        submitting,
    });

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label="Trocar Pokémon"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
        >
            <div className="w-full max-w-2xl rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
                <div className="flex items-start justify-between gap-3">
                    <div>
                        <h3 className="text-base font-bold text-white">
                            Trocar Pokémon
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-300">
                            {subtitle}
                        </p>
                    </div>
                    {canCancel ? (
                        <button
                            type="button"
                            onClick={onCancel}
                            className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                        >
                            Voltar
                        </button>
                    ) : <></>}
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {options.map((option) => {
                        const hpRatio =
                            option.maxHp > 0
                                ? Math.max(
                                      0,
                                      Math.min(100, (option.currentHp / option.maxHp) * 100)
                                  )
                                : 0;
                        const hasSprite = option.spriteUrl.trim().length > 0;
                        return (
                            <button
                                key={option.partyIndex}
                                type="button"
                                disabled={option.disabled}
                                onClick={() => onSelectPokemon(option.partyIndex)}
                                className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${getOptionCardClass(
                                    option
                                )}`}
                            >
                                {hasSprite ? (
                                    <img
                                        src={option.spriteUrl}
                                        alt={option.name}
                                        className="h-12 w-12 shrink-0 object-contain"
                                    />
                                ) : (
                                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-950 text-xs font-bold text-slate-400">
                                        #{option.partyIndex + 1}
                                    </div>
                                )}

                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="truncate text-sm font-bold text-white">
                                            {option.name}
                                        </span>
                                        {renderOptionBadge(option)}
                                    </div>

                                    <div className="mt-1.5 flex items-center justify-between text-xs text-slate-300">
                                        <span>HP</span>
                                        <span>
                                            {option.currentHp}/{option.maxHp}
                                        </span>
                                    </div>

                                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-950">
                                        <div
                                            className={`h-full transition-all ${getHpBarColor(
                                                option.currentHp,
                                                option.maxHp
                                            )}`}
                                            style={{ width: `${hpRatio}%` }}
                                        />
                                    </div>
                                </div>
                            </button>
                        );
                    })}
                </div>

                {canPass ? (
                    <div className="mt-4 flex justify-end">
                        <button
                            type="button"
                            disabled={submitting}
                            onClick={() => onPass(currentSlot)}
                            className="rounded-lg border border-amber-400/60 bg-amber-950/60 px-4 py-2 text-xs font-bold text-amber-100 hover:bg-amber-900/60 disabled:opacity-50"
                        >
                            Sem reservas — passar
                        </button>
                    </div>
                ) : <></>}
            </div>
        </div>
    );
}