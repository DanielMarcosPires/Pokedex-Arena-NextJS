"use client";

import { useState } from "react";
import type { BattleRuleset } from "@/game/battle/pokemonShowdownSimulator";
import type { OnlineRoomRole } from "@/game/online/supabaseRoom";
import {
    copyRoomInviteLink,
    resolveHostStatusText,
    resolveGuestStatusText,
    resolveLobbyHelperText,
} from "./typescript/onlineRoomLobbyHelpers";

interface OnlineRoomPanelProps {
    roomCode: string;
    role: OnlineRoomRole;
    playerName: string;
    opponentName: string;
    opponentConnected: boolean;
    ownReady: boolean;
    opponentReady: boolean;
    settings: BattleRuleset;
    canStart: boolean;
    busy: boolean;
    error: string;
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

    const hasRoom = roomCode.trim().length > 0;
    const isOwner = role === "owner";
    const trimmedName = nameInput.trim();
    const trimmedCode = codeInput.trim();
    const canSubmitCreate = !busy && trimmedName.length > 0;
    const canSubmitJoin = !busy && trimmedCode.length === 8 && trimmedName.length > 0;

    async function handleCopyInvite() {
        const message = await copyRoomInviteLink(roomCode);
        setCopyMessage(message);
    }

    const hostLabel = isOwner
        ? playerName
        : opponentName.trim().length > 0
            ? opponentName
            : "Anfitrião";
    const guestLabel = isOwner
        ? opponentName.trim().length > 0
            ? opponentName
            : "Aguardando jogador..."
        : playerName;
    const hostStatus = resolveHostStatusText({ isOwner, ownReady, opponentReady });
    const guestStatus = resolveGuestStatusText({
        isOwner,
        opponentConnected,
        ownReady,
        opponentReady,
    });
    const helperText = resolveLobbyHelperText({ role, canStart, ownReady, opponentReady });

    return (
        <section className="w-full rounded-2xl border border-violet-500/30 bg-slate-900/90 p-5 text-slate-100 shadow-xl">
            <div className="mb-4 text-center">
                <p className="text-xl font-bold tracking-[0.2em] text-violet-300 uppercase">
                    Sala online
                </p>
                <h2 className="mt-1 text-xl font-black text-white">
                    Jogue com um amigo
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                    Crie uma sala e compartilhe o código ou o link de convite.
                </p>
            </div>

            {!hasRoom ? (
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
                        disabled={!canSubmitCreate}
                        onClick={() => onCreate(trimmedName)}
                        className="rounded-lg bg-violet-500 px-4 py-3 text-sm font-bold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        Criar sala
                    </button>

                    <div className="flex gap-2">
                        <input
                            value={codeInput}
                            maxLength={8}
                            onChange={(event) =>
                                setCodeInput(
                                    event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "")
                                )
                            }
                            onKeyDown={(event) => {
                                if (event.key === "Enter" && canSubmitJoin) {
                                    onJoin(trimmedCode, trimmedName);
                                }
                            }}
                            className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-center font-mono tracking-widest text-white outline-none focus:border-violet-400"
                            placeholder="CÓDIGO"
                            aria-label="Código da sala"
                        />
                        <button
                            type="button"
                            disabled={!canSubmitJoin}
                            onClick={() => onJoin(trimmedCode, trimmedName)}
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
                            onClick={() => void handleCopyInvite()}
                            className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-bold text-slate-200 transition hover:bg-slate-800"
                        >
                            Copiar link
                        </button>
                        {copyMessage ? (
                            <span role="status" className="text-xs text-emerald-300">
                                {copyMessage}
                            </span>
                        ) : null}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                        <div className="rounded-xl border border-sky-500/30 bg-sky-950/30 p-3">
                            <p className="text-xs font-bold text-sky-300 uppercase">
                                Anfitrião
                            </p>
                            <p className="mt-1 font-semibold text-white">{hostLabel}</p>
                            <p className="mt-1 text-xs text-slate-400">{hostStatus}</p>
                        </div>
                        <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-3">
                            <p className="text-xs font-bold text-rose-300 uppercase">
                                Convidado
                            </p>
                            <p className="mt-1 font-semibold text-white">{guestLabel}</p>
                            <p className="mt-1 text-xs text-slate-400">{guestStatus}</p>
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
                                        format:
                                            event.target.value === "doubles"
                                                ? "doubles"
                                                : "singles",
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
                                {settings.format === "doubles"
                                    ? "Dupla (2×2)"
                                    : "Individual (1×1)"}
                            </span>
                        )}
                        {isOwner ? (
                            <button
                                type="button"
                                disabled={busy || !canStart}
                                onClick={onStart}
                                className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-black text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                Iniciar batalha
                            </button>
                        ) : null}
                    </div>

                    {helperText ? (
                        <p className="text-center text-xs text-slate-500">{helperText}</p>
                    ) : null}
                </div>
            )}

            {error ? (
                <p
                    role="alert"
                    className="mt-4 rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-center text-sm text-red-200"
                >
                    {error}
                </p>
            ) : null}

            {hasRoom ? (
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
            ) : null}
        </section>
    );
}