"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Engine } from "@/game/engine/core/Engine";
import { toBattleCombatant } from "@/game/battle/BattleAdapter";
import type { BattleCombatant } from "@/game/battle/BattleStats";
import { ObjectPokemon } from "@/game/pokemon/objectPokemon";
import { BattleScene } from "@/game/scenes/BattleScene";
import { TowerBoard } from "@/components/game/tower/TowerBoard";
import { createKantoTowerRun } from "@/game/tower/towerEngine";
import type { TowerRunState } from "@/game/tower/towerTypes";
import { INITIAL_HUD, mergeHudState, type HudState } from "./battle-hud/types";
import { BattleCenterStage } from "./battle-hud/BattleCenterStage";
import { SwitchPokemonModal } from "./battle-hud/SwitchPokemonModal";
import { TeamBuilderPanel } from "./team-builder/TeamBuilderPanel";
import type { SelectablePokemon } from "./team-builder/PartySlotsPreview";
import type { PokemonMoveOption } from "./team-builder/PokemonActionModal";
import {
    applyChosenMovesToCombatant,
    areAllFainted,
    buildPlayerSwitchMembers,
    MAX_TEAM_SIZE,
    type TowerBattleOverride,
} from "./game-canvas/gameCanvasHelpers";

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
                engine.events.on("battle:switch-request", () => {
                    if (!cancelled) setIsSwitchModalOpen(true);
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
            <div className="w-full rounded border border-slate-800 bg-slate-900/70 p-6 text-center text-sm text-slate-200">
                A carregar dados da PokéAPI...
            </div>
        );
    }

    if (mode === "tower") {
        return (
            <div className="w-full space-y-3 px-4 sm:px-6">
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
            <div className="w-full space-y-3 px-4 sm:px-6">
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

    const isSwitching = hud.phase === "switching";

    return (
        <div className="w-full space-y-3 px-4 sm:px-6">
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