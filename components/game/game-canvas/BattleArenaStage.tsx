"use client";

import { useMemo, type RefObject } from "react";
import type { HudState } from "../battle-hud/types";
import type { SelectablePokemon } from "../team-builder/PartySlotsPreview";
import type { PokemonStats } from "@/game/pokemon/Pokemon";
import { BattleCenterStage } from "../battle-hud/BattleCenterStage";
import { BattlePerspectiveSlot } from "../battle-hud/BattlePerspectiveSlot";
import { SwitchPokemonModal } from "../battle-hud/SwitchPokemonModal";
import {
    buildPlayerSwitchMembers,
    type HudPartyMemberLike,
    type TowerBattleOverride,
} from "./gameCanvasHelpers";
import { SceneState } from "./useOnlineRoomSession";

interface BattleArenaStageProps {
    canvasRef: RefObject<HTMLCanvasElement>;
    sceneStateRef: RefObject<SceneState>;
    hud: HudState;
    playerTeam: SelectablePokemon[];
    towerBattle: TowerBattleOverride;
    isOnlineHostBattle: boolean;
    onlineRoomError: string;
    startingBattle: boolean;
    isManualSwitchModalOpen: boolean;
    setIsManualSwitchModalOpen: (open: boolean) => void;
    onBack: () => void;
    onLeaveRoom: () => void;
}

const EMPTY_TOWER_OVERRIDE: TowerBattleOverride = {
    title: "",
    playerId: "p1",
    playerParty: [],
    enemyParty: [],
    onVictory: () => {},
};

type BattleStatusCondition = NonNullable<
    HudState["playerParty"][number]["status"]
>;

const EMPTY_STATUS = "" as BattleStatusCondition;

const EMPTY_SLOT_SUMMARY: HudState["playerParty"][number] = {
    index: 0,
    name: "",
    spriteUrl: "",
    currentHp: 0,
    maxHp: 1,
    fainted: false,
    isActive: false,
    status: EMPTY_STATUS,
};

const EMPTY_STATS: PokemonStats = {
    hp: 0,
    attack: 0,
    defense: 0,
    specialAttack: 0,
    specialDefense: 0,
    speed: 0,
};

const EMPTY_POKEMON: SelectablePokemon = {
    id: 0,
    name: "",
    getSprites: () => ({ front_default: "" }),
    sprites: { front_default: "" },
    species: "",
    types: [],
    spriteUrl: "",
    stats: EMPTY_STATS,
    moves: [],
};

function readNonEmptyText(value: unknown, fallback: string): string {
    if (typeof value !== "string") {
        return fallback;
    }
    const clean = value.trim();
    return clean.length > 0 ? clean : fallback;
}

function readFiniteNum(value: unknown, fallback: number): number {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function findActiveSlotSummary(
    party: HudState["playerParty"],
    preferredIndex: number
): HudState["playerParty"][number] {
    const list = Array.isArray(party) ? party : [];
    for (let i = 0; i < list.length; i += 1) {
        const member = list[i];
        const memberIndex = readFiniteNum(member.index, -1);
        const memberActive = Boolean(member.isActive);
        if (memberIndex === preferredIndex || memberActive) {
            return {
                index: memberIndex >= 0 ? memberIndex : i,
                name: readNonEmptyText(member.name, ""),
                spriteUrl: readNonEmptyText(member.spriteUrl, ""),
                currentHp: readFiniteNum(member.currentHp, 0),
                maxHp: Math.max(1, readFiniteNum(member.maxHp, 1)),
                fainted: Boolean(member.fainted),
                isActive: memberActive,
                status:
                    typeof member.status === "string"
                        ? (member.status as BattleStatusCondition)
                        : EMPTY_STATUS,
            };
        }
    }

    if (list.length > 0) {
        const first = list[0];
        return {
            index: Math.max(0, readFiniteNum(first.index, 0)),
            name: readNonEmptyText(first.name, ""),
            spriteUrl: readNonEmptyText(first.spriteUrl, ""),
            currentHp: readFiniteNum(first.currentHp, 0),
            maxHp: Math.max(1, readFiniteNum(first.maxHp, 1)),
            fainted: Boolean(first.fainted),
            isActive: Boolean(first.isActive),
            status:
                typeof first.status === "string"
                    ? (first.status as BattleStatusCondition)
                    : EMPTY_STATUS,
        };
    }

    return EMPTY_SLOT_SUMMARY;
}

function switchActiveScenePokemon(
    sceneStateRef: RefObject<SceneState>,
    slotIndex: number
): void {
    const state = sceneStateRef.current;
    if (!state.active) {
        return;
    }
    state.scene.switchPlayerPokemon(slotIndex);
}

export function BattleArenaStage({
    canvasRef,
    sceneStateRef,
    hud,
    playerTeam,
    towerBattle,
    isOnlineHostBattle,
    onlineRoomError,
    startingBattle,
    isManualSwitchModalOpen,
    setIsManualSwitchModalOpen,
    onBack,
    onLeaveRoom,
}: BattleArenaStageProps) {
    const adaptedPlayerParty = useMemo<HudPartyMemberLike[]>(() => {
        const result: HudPartyMemberLike[] = [];
        const hudParty = Array.isArray(hud.playerParty) ? hud.playerParty : [];
        const safeTeam = Array.isArray(playerTeam) ? playerTeam : [];

        for (let index = 0; index < hudParty.length; index += 1) {
            const slot = hudParty[index];
            const fallbackPokemon =
                index < safeTeam.length ? safeTeam[index] : EMPTY_POKEMON;
            const rawHp = readFiniteNum(slot.currentHp, 0);
            const currentHp = rawHp > 0 ? rawHp : 0;
            const rawMaxHp = readFiniteNum(slot.maxHp, 100);
            const maxHp = rawMaxHp > 0 ? rawMaxHp : 100;
            const isFainted = Boolean(slot.fainted) || currentHp <= 0;
            const isActive = !isFainted && Boolean(slot.isActive);
            const fallbackName = readNonEmptyText(
                fallbackPokemon.name,
                `Pokémon ${index + 1}`
            );
            const memberName = readNonEmptyText(slot.name, fallbackName);
            const memberStatus = readNonEmptyText(slot.status, "");

            result.push({
                pokemon: fallbackPokemon,
                name: memberName,
                currentHp,
                hp: currentHp,
                maxHp,
                totalHp: maxHp,
                isFainted,
                fainted: isFainted,
                isActive,
                active: isActive,
                status: memberStatus,
            });
        }

        return result;
    }, [hud.playerParty, playerTeam]);

    const switchMembers = useMemo(
        () => buildPlayerSwitchMembers(adaptedPlayerParty, playerTeam),
        [adaptedPlayerParty, playerTeam]
    );

    const activePlayerSlot = useMemo(() => {
        const activeList = Array.isArray(hud.playerActiveIndexes)
            ? hud.playerActiveIndexes
            : [];
        const firstIdx =
            activeList.length > 0 ? readFiniteNum(activeList[0], 0) : 0;
        const idx = firstIdx >= 0 ? firstIdx : 0;
        return findActiveSlotSummary(hud.playerParty, idx);
    }, [hud.playerParty, hud.playerActiveIndexes]);

    const activeEnemySlot = useMemo(() => {
        const activeList = Array.isArray(hud.enemyActiveIndexes)
            ? hud.enemyActiveIndexes
            : [];
        const firstIdx =
            activeList.length > 0 ? readFiniteNum(activeList[0], 0) : 0;
        const idx = firstIdx >= 0 ? firstIdx : 0;
        return findActiveSlotSummary(hud.enemyParty, idx);
    }, [hud.enemyParty, hud.enemyActiveIndexes]);

    const towerTitle = readNonEmptyText(towerBattle.title, "");
    const hasTowerBattle = towerTitle.length > 0;
    const isFinished = hud.phase === "finished";
    const hudPlayerHp = readFiniteNum(hud.playerHp, 0);
    const activeSlotHp = readFiniteNum(activePlayerSlot.currentHp, 0);
    const isForcedSwitch =
        !isFinished && (hudPlayerHp <= 0 || activeSlotHp <= 0);
    const isVoluntarySwitch =
        !isFinished &&
        !isForcedSwitch &&
        (isManualSwitchModalOpen || hud.phase === "switching");
    const isSwitching = isForcedSwitch || isVoluntarySwitch;

    let headerTitle = "";
    if (hasTowerBattle) {
        headerTitle = towerTitle;
    } else if (isOnlineHostBattle) {
        headerTitle = "Batalha online — você é o anfitrião";
    }

    let backLabel = "Voltar à seleção de equipes";
    if (hasTowerBattle) {
        backLabel = "Voltar à Torre";
    } else if (isOnlineHostBattle) {
        backLabel = "Voltar à sala";
    }

    const trimmedRoomError = readNonEmptyText(onlineRoomError, "");
    const enemyName = readNonEmptyText(activeEnemySlot.name, "");
    const enemySpriteUrl = readNonEmptyText(activeEnemySlot.spriteUrl, "");
    const playerName = readNonEmptyText(activePlayerSlot.name, "");
    const playerSpriteUrl = readNonEmptyText(activePlayerSlot.spriteUrl, "");

    return (
        <div className="battle-mobile-stage w-full min-w-0 space-y-3 px-2 sm:px-6">
            <div className="battle-toolbar flex flex-wrap items-center justify-between gap-2">
                {headerTitle.length > 0 ? (
                    <span
                        className={
                            hasTowerBattle
                                ? "text-sm font-bold text-amber-300"
                                : "text-sm font-bold text-violet-300"
                        }
                    >
                        {headerTitle}
                    </span>
                ) : (
                    <span />
                )}

                <div className="flex items-center gap-2">
                    {isOnlineHostBattle ? (
                        <button
                            type="button"
                            onClick={onLeaveRoom}
                            className="rounded border border-red-500/30 bg-slate-800 px-3 py-1.5 text-sm font-semibold text-red-200 transition hover:bg-red-950/40"
                        >
                            Sair da sala
                        </button>
                    ) : (
                        <></>
                    )}
                    <button
                        type="button"
                        onClick={onBack}
                        className="rounded border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-700"
                    >
                        {backLabel}
                    </button>
                </div>
            </div>

            {isOnlineHostBattle && trimmedRoomError.length > 0 ? (
                <p
                    role="alert"
                    className="rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-sm text-red-200"
                >
                    {trimmedRoomError}
                </p>
            ) : (
                <></>
            )}

            <BattleCenterStage
                canvasRef={canvasRef}
                loading={startingBattle}
                loadingMessage="A carregar dados da PokéAPI..."
                onPointerDown={() => {}}
                perspective="owner"
                isSwitching={isSwitching}
                className=""
            >
                <BattlePerspectiveSlot
                    side="opponent"
                    spriteUrl={enemySpriteUrl}
                    label={enemyName}
                    className=""
                >
                    <span className="sr-only">
                        {enemyName.length > 0 ? enemyName : "Oponente"}
                    </span>
                </BattlePerspectiveSlot>
                <BattlePerspectiveSlot
                    side="player"
                    spriteUrl={playerSpriteUrl}
                    label={playerName}
                    className=""
                >
                    <span className="sr-only">
                        {playerName.length > 0 ? playerName : "Jogador"}
                    </span>
                </BattlePerspectiveSlot>
            </BattleCenterStage>

            <SwitchPokemonModal
                isOpen={isSwitching}
                members={switchMembers}
                forced={isForcedSwitch}
                onClose={() => {
                    if (!isForcedSwitch) {
                        setIsManualSwitchModalOpen(false);
                    }
                }}
                onSelectPokemon={(slotIndex) => {
                    setIsManualSwitchModalOpen(false);
                    switchActiveScenePokemon(sceneStateRef, slotIndex);
                }}
            />
        </div>
    );
}

export { EMPTY_TOWER_OVERRIDE };