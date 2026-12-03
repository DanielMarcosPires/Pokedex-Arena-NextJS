import type { Engine } from "@/game/engine/core/Engine";
import { AssetLoader } from "@/game/engine/graphics/AssetLoader";
import { PokemonShowdownSimulator, type BattleRuleset, type SimulatorRequest } from "../../battle/pokemonShowdownSimulator";
import { cloneParty, createInitialStatStages, type BattleCombatant } from "../../battle/BattleStats";
import { toPartySummary } from "../battleParty";
import { BattleMusicController } from "../../battle/BattleMusic";
import { BattleTurnPhases } from "../../battle/TurnPhases";
import type { BattleMove } from "../../battle/BattleRules";
import type { BattleSide, BattleTargetOption, RenderedMoveEffect } from "../../battle/BattleRenderer";
import { INTRO_VIGNETTE_DURATION, type BattlePhase, type DeferredBattleRequest, type QueuedMoveAnimation } from "./types";

export abstract class BattleSceneCore {
    protected engine: Engine;
    protected music = new BattleMusicController();
    protected assets = new AssetLoader();
    protected simulator = new PokemonShowdownSimulator();
    protected turnPhases = new BattleTurnPhases();
    protected simulatorRequest: SimulatorRequest | null = null;
    protected readonly ruleset: BattleRuleset;
    protected readonly initialPlayerParty: BattleCombatant[];
    protected readonly initialEnemyParty: BattleCombatant[];
    protected readonly playerLabel: string;
    protected readonly enemyLabel: string;
    protected readonly remoteOpponent: boolean;
    protected playerParty: BattleCombatant[] = [];
    protected enemyParty: BattleCombatant[] = [];
    protected activePlayerIndex = 0;
    protected activePlayerSecondIndex: number | null = null;
    protected activeEnemyIndex = 0;
    protected activeEnemySecondIndex: number | null = null;
    protected currentRequestSlot = 0;
    protected pendingChoices: Array<string | null> = [];
    protected forceSwitchSlots: boolean[] = [];
    protected switchOnlyRequest = false;
    protected targetOptions: BattleTargetOption[] = [];
    protected targetingMoveSlot = -1;
    protected shake: Record<BattleSide, [number, number]> = {
        player: [0, 0],
        enemy: [0, 0],
    };
    protected attackTimer: Record<BattleSide, [number, number]> = {
        player: [0, 0],
        enemy: [0, 0],
    };
    protected activeMoveEffect: RenderedMoveEffect | null = null;
    protected activeMoveAnimation: QueuedMoveAnimation | null = null;
    protected moveAnimationQueue: QueuedMoveAnimation[] = [];
    protected currentProtocolMove: QueuedMoveAnimation | null = null;
    protected deferredBattleRequest: DeferredBattleRequest | null = null;
    protected deferredRequestSync: (() => void) | null = null;
    protected phase: BattlePhase = "choosing";
    protected selectedMoveIndex = 0;
    protected statusMessage = "Escolhe um golpe!";
    protected introTimer = 0;
    protected victoryElapsed = 0;
    protected winnerSide: "player" | "enemy" | null = null;
    protected canvasPointerTarget: HTMLCanvasElement | null = null;

    constructor(
        engine: Engine,
        playerParty: BattleCombatant | BattleCombatant[],
        enemyParty: BattleCombatant | BattleCombatant[],
        options?: {
            playerName?: string;
            enemyName?: string;
            ruleset?: BattleRuleset;
            remoteOpponent?: boolean;
        }
    ) {
        this.engine = engine;
        this.initialPlayerParty = cloneParty(Array.isArray(playerParty) ? playerParty : [playerParty]);
        this.initialEnemyParty = cloneParty(Array.isArray(enemyParty) ? enemyParty : [enemyParty]);
        this.playerLabel = options?.playerName?.trim() || "Jogador";
        this.enemyLabel = options?.enemyName?.trim() || "Oponente";
        this.remoteOpponent = options?.remoteOpponent ?? false;
        this.ruleset = options?.ruleset ?? {
            generation: 9,
            format: "singles",
            level: 50,
        };
    }

    protected get isDoublesFormat(): boolean {
        return this.ruleset.format === "doubles";
    }

    protected get player(): BattleCombatant {
        return this.playerParty[this.activePlayerIndex] ?? this.playerParty[0];
    }

    protected get enemy(): BattleCombatant {
        return this.enemyParty[this.activeEnemyIndex] ?? this.enemyParty[0];
    }

    protected get playerSecond(): BattleCombatant | undefined {
        return this.activePlayerSecondIndex === null
            ? undefined
            : this.playerParty[this.activePlayerSecondIndex];
    }

    protected get enemySecond(): BattleCombatant | undefined {
        return this.activeEnemySecondIndex === null
            ? undefined
            : this.enemyParty[this.activeEnemySecondIndex];
    }

    protected get choosingPokemon(): BattleCombatant {
        if (this.currentRequestSlot === 1) {
            if (this.activePlayerSecondIndex !== null) {
                return this.playerParty[this.activePlayerSecondIndex] ?? this.player;
            }
            const firstFaintedAliveFallback = this.playerParty.find(
                (p, idx) => idx !== this.activePlayerIndex && p.currentHp > 0
            );
            if (firstFaintedAliveFallback) return firstFaintedAliveFallback;
        }
        return this.playerParty[this.activePlayerIndex] ?? this.player;
    }

    protected get activePlayerIndexes(): number[] {
        return this.activePlayerSecondIndex === null
            ? [this.activePlayerIndex]
            : [this.activePlayerIndex, this.activePlayerSecondIndex];
    }

    protected get activeEnemyIndexes(): number[] {
        return this.activeEnemySecondIndex === null
            ? [this.activeEnemyIndex]
            : [this.activeEnemyIndex, this.activeEnemySecondIndex];
    }

    protected get pendingPlayerSwitches(): Array<{ slot: number; partyIndex: number }> {
        if (this.phase === "executing") return [];
        return this.pendingChoices.flatMap((choice, slot) => {
            const match = /^switch (\d+)$/.exec(choice ?? "");
            return match ? [{ slot, partyIndex: Number(match[1]) - 1 }] : [];
        });
    }

    protected get displayedMoves(): BattleMove[] {
        if (this.phase === "targeting") {
            return this.targetOptions.map((target, index) => ({
                id: `target-${index}`,
                name: target.name,
                type: "normal",
                category: "status",
                power: 0,
                accuracy: 100,
                description: "Selecionar este alvo.",
            }));
        }
        return this.choosingPokemon?.moves ?? [];
    }

    protected startNewTurnPhase(): void {
        this.turnPhases.startTurn();
        this.emitBattleState();
    }

    protected enterResolutionPhase(): void {
        this.turnPhases.beginResolution();
        this.emitBattleState();
    }

    protected enterFinalPhase(): void {
        this.turnPhases.beginFinal();
        this.emitBattleState();
    }

    protected resetBattleState(): void {
        this.turnPhases.reset();
        this.simulatorRequest = null;
        this.pendingChoices = [];
        this.forceSwitchSlots = [];
        this.switchOnlyRequest = false;
        this.currentRequestSlot = 0;
        this.targetOptions = [];
        this.targetingMoveSlot = -1;
        this.playerParty = cloneParty(this.initialPlayerParty);
        this.enemyParty = cloneParty(this.initialEnemyParty);
        this.activePlayerIndex = 0;
        this.activePlayerSecondIndex =
            this.isDoublesFormat && this.playerParty.length > 1 ? 1 : null;
        this.activeEnemyIndex = 0;
        this.activeEnemySecondIndex =
            this.isDoublesFormat && this.enemyParty.length > 1 ? 1 : null;
        this.shake = { player: [0, 0], enemy: [0, 0] };
        this.attackTimer = { player: [0, 0], enemy: [0, 0] };
        this.activeMoveEffect = null;
        this.activeMoveAnimation = null;
        this.moveAnimationQueue = [];
        this.currentProtocolMove = null;
        this.deferredBattleRequest = null;
        this.deferredRequestSync = null;
        this.phase = "choosing";
        this.selectedMoveIndex = 0;
        this.introTimer = INTRO_VIGNETTE_DURATION;
        this.victoryElapsed = 0;
        this.winnerSide = null;
        this.statusMessage = this.player ? `O que ${this.player.name} vai fazer?` : "Sem Pokémon na equipe!";
        this.emitBattleState();
    }

    protected emitBattleState(): void {
        this.engine.events.emit("battle:state", {
            phase: this.phase,
            turnPhase: this.turnPhases.phase,
            moves: this.displayedMoves,
            selectedMoveIndex: this.selectedMoveIndex,
            canvasControlsVisible: true,
            playerHp: this.player?.currentHp ?? 0,
            playerMaxHp: this.player?.maxHp ?? 100,
            playerStatStages: this.player?.statStages ?? createInitialStatStages(),
            playerSecondHp: this.playerSecond?.currentHp,
            playerSecondMaxHp: this.playerSecond?.maxHp,
            enemyHp: this.enemy?.currentHp ?? 0,
            enemyTypes: this.enemy?.types ?? [],
            enemyMaxHp: this.enemy?.maxHp ?? 100,
            enemySecondHp: this.enemySecond?.currentHp,
            enemySecondMaxHp: this.enemySecond?.maxHp,
            playerParty: toPartySummary(this.playerParty, [
                ...this.activePlayerIndexes,
                ...this.pendingPlayerSwitches.map(({ partyIndex }) => partyIndex),
            ]),
            enemyParty: toPartySummary(this.enemyParty, this.activeEnemyIndexes),
            playerActiveIndexes: this.activePlayerIndexes,
            enemyActiveIndexes: this.activeEnemyIndexes,
            shake: {
                player: [...this.shake.player],
                enemy: [...this.shake.enemy],
            },
            attackTimer: {
                player: [...this.attackTimer.player],
                enemy: [...this.attackTimer.enemy],
            },
            activeMoveEffect: this.activeMoveEffect
                ? {
                      ...this.activeMoveEffect,
                      from: { ...this.activeMoveEffect.from },
                      to: { ...this.activeMoveEffect.to },
                  }
                : null,
            introTimer: this.introTimer,
            victoryElapsed: this.victoryElapsed,
            winnerSide: this.winnerSide,
            message: this.statusMessage,
        });
    }

    protected abstract updateRequestedMoves(slot: number): void;
}