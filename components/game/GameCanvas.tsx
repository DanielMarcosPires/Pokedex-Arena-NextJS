"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Engine } from "@/game/engine/core/Engine";
import { toBattleCombatant } from "@/game/battle/BattleAdapter";
import type { BattleCombatant } from "@/game/battle/BattleStats";
import { KNOWN_MOVE_STATS } from "@/game/battle/Moves/Moves";
import { ObjectPokemon } from "@/game/pokemon/objectPokemon";
import { BattleScene } from "@/game/scenes/BattleScene";
import { TowerBoard } from "@/components/game/tower/TowerBoard";
import { createKantoTowerRun } from "@/game/tower/towerEngine";
import type { TowerRunState } from "@/game/tower/towerTypes";
import { INITIAL_HUD, mergeHudState, type HudState } from "./battle-hud/types";
import { BattleCenterStage } from "./battle-hud/BattleCenterStage";
import {
    SwitchPokemonModal,
    type BattlePartyMember,
} from "./battle-hud/SwitchPokemonModal";
import type { PartySlotState } from "./battle-hud/PartyPokeballs";
import { TeamBuilderPanel } from "./team-builder/TeamBuilderPanel";
import type { SelectablePokemon } from "./team-builder/PartySlotsPreview";
import type { PokemonMoveOption } from "./team-builder/PokemonActionModal";

const MAX_TEAM_SIZE = 6;

type ConvertedCombatant = Awaited<ReturnType<typeof toBattleCombatant>>;
type BattleMoveItem = ConvertedCombatant["moves"][number];

interface TowerBattleOverride {
    title: string;
    playerId: "p1" | "p2";
    playerParty: BattleCombatant[];
    enemyParty: BattleCombatant[];
    onVictory: (updatedPlayerParty?: BattleCombatant[], didWin?: boolean) => void;
}

function toMoveSlug(value: string): string {
    return value
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
}

function applyChosenMovesToCombatant(
    combatant: ConvertedCombatant,
    chosenMoves: PokemonMoveOption[] | undefined
): ConvertedCombatant {
    if (!chosenMoves || chosenMoves.length === 0) {
        return combatant;
    }

    const currentMoves: BattleMoveItem[] = Array.isArray(combatant.moves)
        ? combatant.moves
        : [];

    const mappedMoves: BattleMoveItem[] = chosenMoves.slice(0, 4).map((chosen) => {
        const chosenSlug = toMoveSlug(chosen.name || chosen.id);
        const knownConfig = KNOWN_MOVE_STATS[chosenSlug];

        const existingMatch = currentMoves.find((m) => {
            if (!m || typeof m !== "object") return false;
            const moveObj = m as unknown as Record<string, unknown>;
            const existingSlug = toMoveSlug(String(moveObj.name ?? moveObj.id ?? ""));
            return existingSlug === chosenSlug;
        });

        if (existingMatch && !knownConfig) {
            return existingMatch;
        }

        const category =
            knownConfig?.category ??
            (chosen.category as BattleMoveItem["category"] | undefined) ??
            "physical";

        const power =
            category === "status"
                ? 0
                : (knownConfig?.power ??
                  (typeof chosen.power === "number" ? chosen.power : 40));

        const accuracy =
            knownConfig?.accuracy ??
            (typeof chosen.accuracy === "number" ? chosen.accuracy : 100);

        const type =
            knownConfig?.type ??
            (chosen.type as BattleMoveItem["type"] | undefined) ??
            "normal";

        const description =
            knownConfig?.description ??
            chosen.description ??
            (existingMatch as unknown as { description?: string } | undefined)?.description ??
            "Golpe sem descrição disponível.";

        return {
            id: chosen.id || chosenSlug,
            name: chosen.name,
            type,
            category,
            power,
            accuracy,
            priority: knownConfig?.priority ?? chosen.priority ?? 0,
            protectsSelf: knownConfig?.protectsSelf,
            selfBoost: knownConfig?.selfBoost,
            targetDebuff: knownConfig?.targetDebuff,
            healRatio: knownConfig?.healRatio,
            recoilRatio: knownConfig?.recoilRatio,
            description,
        } as BattleMoveItem;
    });

    return {
        ...combatant,
        moves: mappedMoves,
    };
}

function buildPartyPokeballSlots(
    party: unknown[] | undefined,
    fallbackTeam: SelectablePokemon[]
): PartySlotState[] {
    const source = Array.isArray(party) && party.length > 0 ? party : fallbackTeam;

    return Array.from({ length: MAX_TEAM_SIZE }, (_, index) => {
        const item = source[index];
        if (!item || typeof item !== "object") {
            return "empty";
        }

        const entry = item as Record<string, unknown>;
        const currentHp =
            typeof entry.currentHp === "number"
                ? entry.currentHp
                : typeof entry.hp === "number"
                  ? entry.hp
                  : undefined;
        const isFainted =
            Boolean(entry.isFainted) ||
            Boolean(entry.fainted) ||
            (typeof currentHp === "number" && currentHp <= 0);

        if (isFainted) {
            return "fainted";
        }

        const isActive = Boolean(entry.isActive) || Boolean(entry.active);
        return isActive ? "active" : "available";
    });
}

function buildPlayerSwitchMembers(
    party: unknown[] | undefined,
    fallbackTeam: SelectablePokemon[]
): BattlePartyMember[] {
    const length = Math.max(
        Array.isArray(party) ? party.length : 0,
        fallbackTeam.length
    );

    return Array.from({ length }, (_, index) => {
        const hudEntry =
            Array.isArray(party) && party[index] && typeof party[index] === "object"
                ? (party[index] as Record<string, unknown>)
                : {};
        const fallbackPoke = fallbackTeam[index] ?? { name: `Pokémon ${index + 1}` };

        const pokemon =
            (hudEntry.pokemon as SelectablePokemon | undefined) ?? fallbackPoke;
        const maxHp =
            typeof hudEntry.maxHp === "number"
                ? hudEntry.maxHp
                : typeof hudEntry.totalHp === "number"
                  ? hudEntry.totalHp
                  : 100;
        const currentHp =
            typeof hudEntry.currentHp === "number"
                ? hudEntry.currentHp
                : typeof hudEntry.hp === "number"
                  ? hudEntry.hp
                  : maxHp;
        const isFainted =
            Boolean(hudEntry.isFainted) ||
            Boolean(hudEntry.fainted) ||
            currentHp <= 0;
        const isActive = Boolean(hudEntry.isActive) || Boolean(hudEntry.active);

        return {
            index,
            pokemon,
            currentHp,
            maxHp,
            isActive,
            isFainted,
        };
    });
}

function areAllFainted(party: unknown[] | undefined): boolean {
    if (!Array.isArray(party) || party.length === 0) return false;
    return party.every((member) => {
        if (!member || typeof member !== "object") return true;
        const entry = member as Record<string, unknown>;
        const hp =
            typeof entry.currentHp === "number"
                ? entry.currentHp
                : typeof entry.hp === "number"
                  ? entry.hp
                  : undefined;
        return Boolean(entry.isFainted) || Boolean(entry.fainted) || (typeof hp === "number" && hp <= 0);
    });
}

export function GameCanvas() {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const sceneRef = useRef<BattleScene | null>(null);
    const engineRef = useRef<Engine | null>(null);
    const towerVictoryHandledRef = useRef(false);

    const [mode, setMode] = useState<"setup" | "tower" | "battle">("setup");
    const [towerRun, setTowerRun] = useState<TowerRunState>(() =>
        createKantoTowerRun("Jogador 1", "Jogador 2")
    );
    const [towerBattle, setTowerBattle] = useState<TowerBattleOverride | null>(null);
    const [pool, setPool] = useState<SelectablePokemon[]>([]);
    const [playerTeam, setPlayerTeam] = useState<SelectablePokemon[]>([]);
    const [enemyTeam, setEnemyTeam] = useState<SelectablePokemon[]>([]);
    const [playerMovesBySlot, setPlayerMovesBySlot] = useState<PokemonMoveOption[][]>([]);
    const [enemyMovesBySlot, setEnemyMovesBySlot] = useState<PokemonMoveOption[][]>([]);

    const [loading, setLoading] = useState(true);
    const [startingBattle, setStartingBattle] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [hud, setHud] = useState<HudState>(INITIAL_HUD);
    const [isSwitchModalOpen, setIsSwitchModalOpen] = useState(false);

    useEffect(() => {
        let cancelled = false;

        async function loadPool() {
            try {
                setLoading(true);
                setError(null);

                const pokemons = await ObjectPokemon();
                if (cancelled) return;

                if (!pokemons || pokemons.length < 2) {
                    throw new Error("Não foi possível obter Pokémon suficientes.");
                }

                setPool(pokemons);
                setLoading(false);
            } catch (err) {
                if (!cancelled) {
                    setError(err instanceof Error ? err.message : "Erro ao carregar Pokémon.");
                    setLoading(false);
                }
            }
        }

        loadPool();

        return () => {
            cancelled = true;
            sceneRef.current = null;
            engineRef.current?.stop();
            engineRef.current = null;
        };
    }, []);

    useEffect(() => {
        if (mode !== "battle") return;

        let cancelled = false;

        async function startBattleEngine() {
            const canvas = canvasRef.current;
            if (!canvas) return;

            try {
                setStartingBattle(true);
                setError(null);
                setHud(INITIAL_HUD);
                setIsSwitchModalOpen(false);
                towerVictoryHandledRef.current = false;

                let finalPlayerCombatants: BattleCombatant[];
                let finalEnemyCombatants: BattleCombatant[];

                if (towerBattle) {
                    finalPlayerCombatants = towerBattle.playerParty;
                    finalEnemyCombatants = towerBattle.enemyParty;
                } else {
                    const [convertedPlayer, convertedEnemy] = await Promise.all([
                        Promise.all(
                            playerTeam.map(async (p, idx) =>
                                applyChosenMovesToCombatant(
                                    await toBattleCombatant(p, "player"),
                                    playerMovesBySlot[idx]
                                )
                            )
                        ),
                        Promise.all(
                            enemyTeam.map(async (p, idx) =>
                                applyChosenMovesToCombatant(
                                    await toBattleCombatant(p, "enemy"),
                                    enemyMovesBySlot[idx]
                                )
                            )
                        ),
                    ]);
                    if (cancelled) return;

                    finalPlayerCombatants = convertedPlayer;
                    finalEnemyCombatants = convertedEnemy;
                }

                engineRef.current?.stop();
                const engine = new Engine(canvas);
                engineRef.current = engine;

                const scene = new BattleScene(
                    engine,
                    finalPlayerCombatants,
                    finalEnemyCombatants
                );
                sceneRef.current = scene;

                engine.events.on("battle:state", (payload: unknown) => {
                    if (!cancelled) {
                        setHud((prev) => mergeHudState(prev, payload));
                    }
                });

                await scene.init();
                if (cancelled) return;

                engine.setScene(scene);
                engine.start();
                setStartingBattle(false);
            } catch (err) {
                if (!cancelled) {
                    setError(err instanceof Error ? err.message : "Erro ao iniciar a batalha.");
                    setStartingBattle(false);
                }
            }
        }

        startBattleEngine();

        return () => {
            cancelled = true;
            sceneRef.current = null;
            engineRef.current?.stop();
            engineRef.current = null;
        };
    }, [mode, towerBattle, playerTeam, enemyTeam, playerMovesBySlot, enemyMovesBySlot]);

    useEffect(() => {
        if (mode === "battle" && hud.phase === "switching") {
            setIsSwitchModalOpen(true);
        }
    }, [mode, hud.phase]);

    useEffect(() => {
        if (mode !== "battle" || !towerBattle || towerVictoryHandledRef.current) return;

        const phase = String(hud.phase ?? "").toLowerCase();
        const hudRecord = hud as unknown as Record<string, unknown>;
        const winner = String(hudRecord.winner ?? hudRecord.result ?? "").toLowerCase();

        const enemyAllFainted = areAllFainted(hud.enemyParty);
        const playerAllFainted = areAllFainted(hud.playerParty);

        const isDefeat =
            playerAllFainted ||
            phase.includes("defeat") ||
            phase.includes("lose") ||
            phase.includes("lost") ||
            winner.includes("enemy") ||
            winner.includes("bot") ||
            winner.includes("defeat") ||
            winner.includes("lose");

        const isPlayerVictory =
            !isDefeat &&
            (enemyAllFainted ||
                phase.includes("victory") ||
                phase.includes("win") ||
                winner.includes("player") ||
                winner.includes("win") ||
                winner.includes("victory"));

        const isAnyEnd =
            isPlayerVictory ||
            isDefeat ||
            phase.includes("gameover") ||
            phase.includes("finished") ||
            phase.includes("ended");

        if (!isAnyEnd) return;

        towerVictoryHandledRef.current = true;
        const onWin = towerBattle.onVictory;
        const partySnapshot = towerBattle.playerParty;

        setTowerBattle(null);
        sceneRef.current = null;
        engineRef.current?.stop();
        engineRef.current = null;
        setMode("tower");

        onWin(partySnapshot, isPlayerVictory);
    }, [mode, hud, towerBattle]);

    const playerPokeballs = useMemo(
        () => buildPartyPokeballSlots(hud.playerParty, playerTeam),
        [hud.playerParty, playerTeam]
    );

    const enemyPokeballs = useMemo(
        () => buildPartyPokeballSlots(hud.enemyParty, enemyTeam),
        [hud.enemyParty, enemyTeam]
    );

    const switchMembers = useMemo(
        () => buildPlayerSwitchMembers(hud.playerParty, playerTeam),
        [hud.playerParty, playerTeam]
    );

    function handleAddPokemon(
        target: "player" | "enemy",
        pokemon: SelectablePokemon,
        selectedMoves: PokemonMoveOption[] = []
    ) {
        const currentTeam = target === "player" ? playerTeam : enemyTeam;
        if (currentTeam.length >= MAX_TEAM_SIZE) return;

        const teamSetter = target === "player" ? setPlayerTeam : setEnemyTeam;
        const movesSetter = target === "player" ? setPlayerMovesBySlot : setEnemyMovesBySlot;

        teamSetter((prev) => (prev.length >= MAX_TEAM_SIZE ? prev : [...prev, pokemon]));
        movesSetter((prev) =>
            prev.length >= MAX_TEAM_SIZE ? prev : [...prev, selectedMoves.slice(0, 4)]
        );
    }

    function handleRemovePokemon(target: "player" | "enemy", index: number) {
        const teamSetter = target === "player" ? setPlayerTeam : setEnemyTeam;
        const movesSetter = target === "player" ? setPlayerMovesBySlot : setEnemyMovesBySlot;

        teamSetter((prev) => prev.filter((_, idx) => idx !== index));
        movesSetter((prev) => prev.filter((_, idx) => idx !== index));
    }

    function handleUpdateMoves(
        target: "player" | "enemy",
        index: number,
        moves: PokemonMoveOption[]
    ) {
        const movesSetter = target === "player" ? setPlayerMovesBySlot : setEnemyMovesBySlot;
        movesSetter((prev) => {
            const next = [...prev];
            next[index] = moves.slice(0, 4);
            return next;
        });
    }

    function handleRandomizeOne(target: "player" | "enemy") {
        if (pool.length === 0) return;

        const currentTeam = target === "player" ? playerTeam : enemyTeam;
        if (currentTeam.length >= MAX_TEAM_SIZE) return;

        const randomIndex = Math.floor(Math.random() * pool.length);
        const chosenPoke = pool[randomIndex];

        const teamSetter = target === "player" ? setPlayerTeam : setEnemyTeam;
        const movesSetter = target === "player" ? setPlayerMovesBySlot : setEnemyMovesBySlot;

        teamSetter((prev) => (prev.length >= MAX_TEAM_SIZE ? prev : [...prev, chosenPoke]));
        movesSetter((prev) => (prev.length >= MAX_TEAM_SIZE ? prev : [...prev, []]));
    }

    function handleClearTeam(target: "player" | "enemy") {
        const teamSetter = target === "player" ? setPlayerTeam : setEnemyTeam;
        const movesSetter = target === "player" ? setPlayerMovesBySlot : setEnemyMovesBySlot;

        teamSetter([]);
        movesSetter([]);
    }

    function handleBackFromBattle() {
        setIsSwitchModalOpen(false);
        sceneRef.current = null;
        engineRef.current?.stop();
        engineRef.current = null;

        if (towerBattle) {
            setTowerBattle(null);
            setMode("tower");
            return;
        }

        setMode("setup");
    }

    if (error) {
        return (
            <div className="rounded border border-red-500/40 bg-red-950/30 p-4 text-sm text-red-200">
                {error}
            </div>
        );
    }

    if (loading) {
        return (
            <div className="mx-auto w-full max-w-350 rounded border border-slate-800 bg-slate-900/70 p-6 text-center text-sm text-slate-200">
                A carregar dados da PokéAPI...
            </div>
        );
    }

    if (mode === "tower") {
        return (
            <div className="mx-auto w-full max-w-5xl space-y-3 px-2">
                <div className="flex justify-end">
                    <button
                        type="button"
                        onClick={() => {
                            setTowerBattle(null);
                            setMode("setup");
                        }}
                        className="rounded border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-700"
                    >
                        Voltar à seleção de equipes
                    </button>
                </div>

                <TowerBoard
                    run={towerRun}
                    onUpdateRun={setTowerRun}
                    onStartBattle={({ title, playerId, playerParty, enemyParty, onVictory }) => {
                        setTowerBattle({ title, playerId, playerParty, enemyParty, onVictory });
                        setMode("battle");
                    }}
                />
            </div>
        );
    }

    if (mode === "setup") {
        return (
            <div className="mx-auto w-full max-w-6xl space-y-3 px-2">
                <div className="flex justify-end">
                    {/* <button
                        type="button"
                        onClick={() => setMode("tower")}
                        className="rounded border border-amber-400/60 bg-amber-500/20 px-4 py-1.5 text-sm font-bold text-amber-200 transition hover:bg-amber-500/30"
                    >
                        Entrar no Modo Torre (2 Jogadores)
                    </button> */}
                </div>

                <TeamBuilderPanel
                    pool={pool}
                    playerTeam={playerTeam}
                    enemyTeam={enemyTeam}
                    playerMovesBySlot={playerMovesBySlot}
                    enemyMovesBySlot={enemyMovesBySlot}
                    maxSlots={MAX_TEAM_SIZE}
                    startingBattle={startingBattle}
                    onAddPokemon={handleAddPokemon}
                    onRemovePokemon={handleRemovePokemon}
                    onUpdateMoves={handleUpdateMoves}
                    onRandomizeOne={handleRandomizeOne}
                    onClearTeam={handleClearTeam}
                    onStartBattle={() => {
                        setTowerBattle(null);
                        setMode("battle");
                    }}
                />
            </div>
        );
    }

    const canSwitch = hud.phase === "choosing" || hud.phase === "switching";
    const isSwitching = hud.phase === "switching";

    return (
        <div className="mx-auto w-full max-w-5xl space-y-3 px-2">
            <div className="flex items-center justify-between gap-2">
                {towerBattle ? (
                    <span className="text-sm font-bold text-amber-300">
                        {towerBattle.title}
                    </span>
                ) : (
                    <span />
                )}

                <button
                    type="button"
                    onClick={handleBackFromBattle}
                    className="rounded border border-slate-700 bg-slate-800 px-3 py-1.5 text-lg font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-700"
                >
                    {towerBattle ? "Voltar à Torre" : "Voltar à seleção de equipes"}
                </button>
            </div>

            <BattleCenterStage
                canvasRef={canvasRef}
                loading={startingBattle}
                hud={hud}
                playerPokeballs={playerPokeballs}
                enemyPokeballs={enemyPokeballs}
                canSwitch={canSwitch}
                isSwitching={isSwitching}
                onOpenSwitchModal={() => setIsSwitchModalOpen(true)}
                onSelectMove={(index) => sceneRef.current?.selectMove(index)}
                onRestart={() => sceneRef.current?.restart()}
            />

            <SwitchPokemonModal
                isOpen={isSwitchModalOpen}
                members={switchMembers}
                forced={isSwitching}
                onClose={() => setIsSwitchModalOpen(false)}
                onSelectPokemon={(slotIndex) => sceneRef.current?.switchPlayerPokemon(slotIndex)}
            />
        </div>
    );
}