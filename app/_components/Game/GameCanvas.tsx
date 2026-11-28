"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Engine } from "@/app/_engine/core/Engine";
import { toBattleCombatant } from "@/app/_game/battle/BattleAdapter";
import { ObjectPokemon } from "@/app/_classes/objectPokemon";
import { BattleScene } from "@/app/_game/scenes/BattleScene";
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
    const templateMove = currentMoves[0] as unknown as Record<string, unknown> | undefined;

    const mappedMoves: BattleMoveItem[] = chosenMoves.slice(0, 4).map((chosen) => {
        const existingMatch = currentMoves.find((m) => {
            if (!m || typeof m !== "object") return false;
            const moveObj = m as unknown as Record<string, unknown>;
            return (
                String(moveObj.name ?? "").toLowerCase() === chosen.name.toLowerCase()
            );
        });

        if (existingMatch) {
            return existingMatch;
        }

        const builtMove: Record<string, unknown> = {
            ...(templateMove ?? {}),
            id: chosen.id,
            name: chosen.name,
            type: chosen.type ?? (templateMove?.type as string | undefined) ?? "normal",
            power:
                typeof chosen.power === "number"
                    ? chosen.power
                    : ((templateMove?.power as number | null | undefined) ?? 40),
            accuracy:
                typeof chosen.accuracy === "number"
                    ? chosen.accuracy
                    : ((templateMove?.accuracy as number | null | undefined) ?? 100),
            category:
                chosen.category ??
                (templateMove?.category as string | undefined) ??
                "physical",
        };

        return builtMove as unknown as BattleMoveItem;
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

export function GameCanvas() {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const sceneRef = useRef<BattleScene | null>(null);
    const engineRef = useRef<Engine | null>(null);

    const [mode, setMode] = useState<"setup" | "battle">("setup");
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

                engineRef.current?.stop();
                const engine = new Engine(canvas);
                engineRef.current = engine;

                const scene = new BattleScene(engine, convertedPlayer, convertedEnemy);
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
    }, [mode, playerTeam, enemyTeam, playerMovesBySlot, enemyMovesBySlot]);

    useEffect(() => {
        if (mode === "battle" && hud.phase === "switching") {
            setIsSwitchModalOpen(true);
        }
    }, [mode, hud.phase]);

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

    function handleBackToSetup() {
        setIsSwitchModalOpen(false);
        sceneRef.current = null;
        engineRef.current?.stop();
        engineRef.current = null;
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

    if (mode === "setup") {
        return (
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
                onStartBattle={() => setMode("battle")}
            />
        );
    }

    const canSwitch = hud.phase === "choosing" || hud.phase === "switching";
    const isSwitching = hud.phase === "switching";

    return (
        <div className="mx-auto w-full max-w-5xl space-y-3 px-2">
            <div className="flex justify-end">
                <button
                    type="button"
                    onClick={handleBackToSetup}
                    className="rounded border border-slate-700 bg-slate-800 px-3 py-1.5 text-lg font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-700"
                >
                    Voltar à seleção de equipes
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