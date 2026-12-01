"use client";

import React from "react";
import { SelectablePokemon } from "../team-builder/PartySlotsPreview";

export type MemberStatusCondition =
    | "poison"
    | "bad-poison"
    | "sleep"
    | "burn"
    | "paralysis"
    | "freeze"
    | "none"
    | null;

export interface BattlePartyMember {
    index: number;
    pokemon: SelectablePokemon;
    currentHp: number;
    maxHp: number;
    status?: MemberStatusCondition;
    isActive: boolean;
    isFainted: boolean;
}

interface SwitchPokemonModalProps {
    isOpen: boolean;
    members: BattlePartyMember[];
    forced?: boolean;
    onClose: () => void;
    onSelectPokemon: (index: number) => void;
}

function getSprite(poke: SelectablePokemon): string | undefined {
    return poke.getSprites?.()?.front_default ?? poke.sprites?.front_default;
}

function StatusBadge({ status }: { status?: MemberStatusCondition }) {
    if (!status || status === "none") return null;

    if (status === "poison" || status === "bad-poison") {
        const isToxic = status === "bad-poison";
        return (
            <span
                title={isToxic ? "Gravemente envenenado" : "Envenenado"}
                className="shrink-0 rounded border border-purple-300/40 bg-purple-600/90 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-purple-50"
            >
                {isToxic ? "TOX" : "PSN"}
            </span>
        );
    }

    if (status === "sleep") {
        return (
            <span
                title="Dormindo"
                className="shrink-0 rounded border border-slate-300/40 bg-slate-600/90 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-100"
            >
                SLP
            </span>
        );
    }

    const statusLabels = {
        burn: {
            label: "BRN",
            title: "Queimado",
            className: "border-orange-300/40 bg-orange-700/90 text-orange-50",
        },
        paralysis: {
            label: "PAR",
            title: "Paralisado",
            className: "border-yellow-300/40 bg-yellow-700/90 text-yellow-50",
        },
        freeze: {
            label: "FRZ",
            title: "Congelado",
            className: "border-sky-300/40 bg-sky-700/90 text-sky-50",
        },
    } as const;

    if (status === "burn" || status === "paralysis" || status === "freeze") {
        const badge = statusLabels[status];
        return (
            <span
                title={badge.title}
                className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${badge.className}`}
            >
                {badge.label}
            </span>
        );
    }

    return null;
}

export function SwitchPokemonModal({
    isOpen,
    members,
    forced = false,
    onClose,
    onSelectPokemon,
}: SwitchPokemonModalProps) {
    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4"
            role="presentation"
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label="Trocar Pokémon da equipe"
                className="w-full max-w-2xl rounded-2xl border border-slate-700 bg-slate-900 p-5 text-slate-100 shadow-2xl"
            >
                <header className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
                    <div>
                        <h2 className="text-base font-bold text-white">
                            {forced ? "Escolha o próximo Pokémon" : "Trocar Pokémon"}
                        </h2>
                        <p className="text-xs text-slate-400">
                            Selecione um Pokémon disponível da sua equipe para entrar em campo.
                        </p>
                    </div>

                    {!forced && (
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-700"
                        >
                            Voltar
                        </button>
                    )}
                </header>

                <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {members.map((member) => {
                        const sprite = getSprite(member.pokemon);
                        const disabled = member.isActive || member.isFainted;
                        const hpPercent =
                            member.maxHp > 0
                                ? Math.max(0, Math.min(100, (member.currentHp / member.maxHp) * 100))
                                : 0;

                        return (
                            <button
                                key={`${member.pokemon.name}-${member.index}`}
                                type="button"
                                disabled={disabled}
                                onClick={() => {
                                    onSelectPokemon(member.index);
                                }}
                                className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-all ${
                                    member.isActive
                                        ? "border-sky-400/60 bg-sky-950/35 opacity-80"
                                        : member.isFainted
                                          ? "border-slate-800 bg-slate-950/60 opacity-45"
                                          : "cursor-pointer border-slate-700 bg-slate-800/80 hover:-translate-y-0.5 hover:border-emerald-400 hover:bg-slate-800"
                                } disabled:cursor-not-allowed`}
                            >
                                {sprite && (
                                    <img
                                        src={sprite}
                                        alt={member.pokemon.name}
                                        className="h-14 w-14 shrink-0 object-contain"
                                    />
                                )}

                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex min-w-0 items-center gap-1.5">
                                            <span className="truncate text-sm font-bold capitalize text-white">
                                                {member.pokemon.name}
                                            </span>
                                            <StatusBadge status={member.status} />
                                        </div>

                                        {member.isActive && (
                                            <span className="shrink-0 rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-sky-300">
                                                Em campo
                                            </span>
                                        )}
                                        {member.isFainted && (
                                            <span className="shrink-0 rounded bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-300">
                                                Derrotado
                                            </span>
                                        )}
                                    </div>

                                    <div className="mt-1.5 flex items-center justify-between text-xs text-slate-300">
                                        <span>HP</span>
                                        <span>
                                            {Math.max(0, member.currentHp)}/{member.maxHp}
                                        </span>
                                    </div>

                                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-950">
                                        <div
                                            style={{ width: `${hpPercent}%` }}
                                            className={`h-full transition-all ${
                                                hpPercent > 50
                                                    ? "bg-emerald-400"
                                                    : hpPercent > 20
                                                      ? "bg-amber-400"
                                                      : "bg-rose-500"
                                            }`}
                                        />
                                    </div>
                                </div>
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}