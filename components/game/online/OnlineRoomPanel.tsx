"use client";

import { useState } from "react";
import type { BattleRuleset } from "@/game/battle/pokemonShowdownSimulator";
import type { OnlineRoomRole } from "@/game/online/supabaseRoom";

interface OnlineRoomPanelProps {
    roomCode: string | null;
    role: OnlineRoomRole | null;
    playerName: string;
    opponentName: string | null;
    opponentConnected: boolean;
    ownReady: boolean;
    opponentReady: boolean;
    settings: BattleRuleset;
    canStart: boolean;
    busy: boolean;
    error: string | null;
    onCreate: (name: string) => void;
    onJoin: (code: string, name: string) => void;
    onLeave: () => void;
    onSettingsChange: (settings: BattleRuleset) => void;
    onStart: () => void;
}

export function OnlineRoomPanel({
    roomCode,
    role,
    playerName,
    opponentName,
    opponentConnected,
    ownReady,
    opponentReady,
    settings,
    canStart,
    busy,
    error,
    onCreate,
    onJoin,
    onLeave,
    onSettingsChange,
    onStart,
}: OnlineRoomPanelProps) {
    const [nameInput, setNameInput] = useState(playerName);
    const [codeInput, setCodeInput] = useState("");
    const [copyMessage, setCopyMessage] = useState("");
    const isOwner = role === "owner";

    async function copyInviteLink() {
        const inviteUrl = new URL(window.location.href);
        inviteUrl.searchParams.set("room", roomCode ?? "");
        try {
            await navigator.clipboard.writeText(inviteUrl.toString());
            setCopyMessage("Link copiado!");
        } catch {
            setCopyMessage("Não foi possível copiar o link.");
        }
    }

    return (
        <section className="mx-auto w-full max-w-4xl rounded-2xl border border-violet-500/30 bg-slate-900/90 p-5 text-slate-100 shadow-xl">
            <div className="mb-4 text-center">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-violet-300">
                    Sala online
                </p>
                <h2 className="mt-1 text-xl font-black text-white">
                    Jogue com um amigo
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                    Crie uma sala e compartilhe o código ou o link de convite.
                </p>
            </div>

            {!roomCode ? (
                <div className="mx-auto grid max-w-2xl gap-4 sm:grid-cols-2">
                    <label className="flex flex-col gap-2 text-sm font-semibold text-slate-300 sm:col-span-2">
                        Seu nome na sala
                        <input
                            value={nameInput}
                            maxLength={24}
                            onChange={(event) => setNameInput(event.target.value)}
                            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white outline-none focus:border-violet-400"
                            placeholder="Jogador"
                        />
                    </label>

                    <button
                        type="button"
                        disabled={busy || !nameInput.trim()}
                        onClick={() => onCreate(nameInput.trim())}
                        className="rounded-lg bg-violet-500 px-4 py-3 text-sm font-bold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        Criar sala
                    </button>

                    <div className="flex gap-2">
                        <input
                            value={codeInput}
                            maxLength={8}
                            onChange={(event) =>
                                setCodeInput(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))
                            }
                            onKeyDown={(event) => {
                                if (event.key === "Enter" && codeInput.length === 8 && nameInput.trim()) {
                                    onJoin(codeInput.trim(), nameInput.trim());
                                }
                            }}
                            className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-center font-mono tracking-widest text-white outline-none focus:border-violet-400"
                            placeholder="CÓDIGO"
                            aria-label="Código da sala"
                        />
                        <button
                            type="button"
                            disabled={busy || codeInput.length !== 8 || !nameInput.trim()}
                            onClick={() => onJoin(codeInput.trim(), nameInput.trim())}
                            className="rounded-lg border border-violet-400/50 px-4 py-2 text-sm font-bold text-violet-200 transition hover:bg-violet-500/15 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            Entrar
                        </button>
                    </div>
                </div>
            ) : (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-center gap-2">
                        <span className="text-sm text-slate-400">Código:</span>
                        <strong className="rounded-lg border border-slate-700 bg-slate-950 px-4 py-2 font-mono text-lg tracking-[0.25em] text-white">
                            {roomCode}
                        </strong>
                        <button
                            type="button"
                            onClick={() => void copyInviteLink()}
                            className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-bold text-slate-200 transition hover:bg-slate-800"
                        >
                            Copiar link
                        </button>
                        {copyMessage && (
                            <span role="status" className="text-xs text-emerald-300">
                                {copyMessage}
                            </span>
                        )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                        <div className="rounded-xl border border-sky-500/30 bg-sky-950/30 p-3">
                            <p className="text-xs font-bold uppercase text-sky-300">
                                Anfitrião
                            </p>
                            <p className="mt-1 font-semibold text-white">
                                {isOwner ? playerName : opponentName ?? "Anfitrião"}
                            </p>
                            <p className="mt-1 text-xs text-slate-400">
                                {isOwner ? (ownReady ? "Time confirmado" : "Escolhendo o time") : "Dono das regras"}
                            </p>
                        </div>
                        <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-3">
                            <p className="text-xs font-bold uppercase text-rose-300">
                                Convidado
                            </p>
                            <p className="mt-1 font-semibold text-white">
                                {isOwner ? opponentName ?? "Aguardando jogador..." : playerName}
                            </p>
                            <p className="mt-1 text-xs text-slate-400">
                                {!opponentConnected
                                    ? "Aguardando conexão"
                                    : isOwner
                                      ? opponentReady
                                          ? "Time confirmado"
                                          : "Escolhendo o time"
                                      : ownReady
                                        ? "Time confirmado"
                                        : "Escolha seu time"}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                        <span className="text-sm font-semibold text-slate-300">
                            Formato da sala
                        </span>
                        {isOwner ? (
                            <select
                                value={settings.format}
                                disabled={busy}
                                onChange={(event) =>
                                    onSettingsChange({
                                        ...settings,
                                        format: event.target.value === "doubles" ? "doubles" : "singles",
                                    })
                                }
                                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-bold text-white"
                            >
                                <option value="singles">Individual (1×1)</option>
                                <option value="doubles" disabled={settings.generation < 3}>
                                    Dupla (2×2)
                                </option>
                            </select>
                        ) : (
                            <span className="rounded-lg bg-slate-800 px-3 py-2 text-sm font-bold text-white">
                                {settings.format === "doubles" ? "Dupla (2×2)" : "Individual (1×1)"}
                            </span>
                        )}
                        {isOwner && (
                            <button
                                type="button"
                                disabled={busy || !canStart}
                                onClick={onStart}
                                className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-black text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                Iniciar batalha
                            </button>
                        )}
                    </div>

                    {isOwner && !canStart && (
                        <p className="text-center text-xs text-slate-500">
                            Confirme seu time e aguarde o convidado confirmar o dele.
                        </p>
                    )}
                    {!isOwner && (
                        <p className="text-center text-xs text-slate-500">
                            {ownReady && opponentReady
                                ? "Os dois times estão confirmados. O anfitrião iniciará a batalha."
                                : "Confirme seu time no painel abaixo quando estiver pronto."}
                        </p>
                    )}
                </div>
            )}

            {error && (
                <p role="alert" className="mt-4 rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-center text-sm text-red-200">
                    {error}
                </p>
            )}

            {roomCode && (
                <div className="mt-4 text-center">
                    <button
                        type="button"
                        disabled={busy}
                        onClick={onLeave}
                        className="rounded-lg border border-red-500/30 px-4 py-2 text-xs font-bold text-red-200 transition hover:bg-red-950/40 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        Sair da sala
                    </button>
                </div>
            )}
        </section>
    );
}
