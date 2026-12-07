import type { Engine } from "@/game/engine/core/Engine";
import { AssetLoader } from "@/game/engine/graphics/AssetLoader";
import {
    PokemonShowdownSimulator,
    type BattleRuleset,
    type SimulatorRequest,
} from "../../../battle/pokemonShowdownSimulator";
import {
    cloneParty,
    createInitialStatStages,
    type BattleCombatant,
} from "../../../battle/BattleStats";
import { toPartySummary } from "../../battleParty";
import { BattleMusicController } from "../../../battle/BattleMusic";
import { BattleTurnPhases } from "../../../battle/TurnPhases";
import type { BattleMove } from "../../../battle/BattleRules";
import type {
    BattleSide,
    BattleTargetOption,
    RenderedMoveEffect,
} from "../../../battle/BattleRenderer";
import {
    INTRO_VIGNETTE_DURATION,
    type BattlePhase,
    type DeferredBattleRequest,
    type QueuedMoveAnimation,
} from "./types";
import { BattleTerrain } from "@/game/battle/animations/effects/TerrainEffects";

export interface PendingPlayerSwitch {
    slot: number;
    partyIndex: number;
}

export interface BattleStateEventPayload {
    currentTurn: number;
    activeTerrain: BattleTerrain;
    terrainElapsed: number;
    terrainRemainingTurns: number;
    isDoubles: boolean;
    activeMoveEffect: RenderedMoveEffect;
    phase: BattlePhase;
    turnPhase: BattleTurnPhases["phase"];
    moves: BattleMove[];
    selectedMoveIndex: number;
    canvasControlsVisible: boolean;
    playerHp: number;
    playerMaxHp: number;
    playerStatStages: ReturnType<typeof createInitialStatStages>;
    playerSecondHp: number;
    playerSecondMaxHp: number;
    enemyHp: number;
    enemyTypes: BattleCombatant["types"];
    enemyMaxHp: number;
    enemySecondHp: number;
    enemySecondMaxHp: number;
    playerParty: ReturnType<typeof toPartySummary>;
    enemyParty: ReturnType<typeof toPartySummary>;
    playerActiveIndexes: number[];
    enemyActiveIndexes: number[];
    shake: Record<BattleSide, [number, number]>;
    attackTimer: Record<BattleSide, [number, number]>;
    introTimer: number;
    victoryElapsed: number;
    winnerSide: "player" | "enemy" | "none";
    message: string;
}

const DEFAULT_BATTLE_RULESET: BattleRuleset = {
    generation: 9,
    format: "singles",
    level: 50,
};

const EMPTY_STAT_STAGES = createInitialStatStages();

const EMPTY_COMBATANT: BattleCombatant = {
    uid: "",
    hp: 0,
    id: "",
    name: "",
    species: "",
    level: 0,
    ability: "",
    item: "",
    nature: "",
    evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    ivs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    types: [],
    spriteUrl: "",
    maxHp: 0,
    currentHp: 0,
    attack: 0,
    defense: 0,
    specialAttack: 0,
    specialDefense: 0,
    speed: 0,
    moves: [],
    status: "none",
    sleepTurns: 0,
    toxicTurns: 0,
    baseStats: {
        attack: 0,
        defense: 0,
        specialAttack: 0,
        specialDefense: 0,
        speed: 0,
    },
    statStages: EMPTY_STAT_STAGES,
} as BattleCombatant;

const EMPTY_MOVE_EFFECT: RenderedMoveEffect = {
    moveName: "",
    moveType: "normal",
    moveCategory: "physical",
    boostStat: "attack",
    from: { x: 0, y: 0 },
    to: { x: 0, y: 0 },
    elapsed: 0,
    duration: 0,
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readFiniteNumber(value: unknown, fallback: number): number {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function readNonEmptyString(value: unknown, fallback: string): string {
    if (typeof value !== "string") {
        return fallback;
    }
    const clean = value.trim();
    return clean.length > 0 ? clean : fallback;
}

function createEmptyCombatant(): BattleCombatant {
    return {
        uid: "",
        hp: EMPTY_COMBATANT.hp,
        id: EMPTY_COMBATANT.id,
        name: EMPTY_COMBATANT.name,
        species: EMPTY_COMBATANT.species,
        level: EMPTY_COMBATANT.level,
        ability: EMPTY_COMBATANT.ability,
        item: EMPTY_COMBATANT.item,
        nature: EMPTY_COMBATANT.nature,
        evs: {
            hp: 0,
            atk: 0,
            def: 0,
            spa: 0,
            spd: 0,
            spe: 0,
        },
        ivs: {
            hp: 0,
            atk: 0,
            def: 0,
            spa: 0,
            spd: 0,
            spe: 0,
        },
        types: [],
        spriteUrl: EMPTY_COMBATANT.spriteUrl,
        maxHp: EMPTY_COMBATANT.maxHp,
        currentHp: EMPTY_COMBATANT.currentHp,
        attack: EMPTY_COMBATANT.attack,
        defense: EMPTY_COMBATANT.defense,
        specialAttack: EMPTY_COMBATANT.specialAttack,
        specialDefense: EMPTY_COMBATANT.specialDefense,
        speed: EMPTY_COMBATANT.speed,
        moves: [],
        status: EMPTY_COMBATANT.status,
        sleepTurns: EMPTY_COMBATANT.sleepTurns,
        toxicTurns: EMPTY_COMBATANT.toxicTurns,
        baseStats: {
            attack: 0,
            defense: 0,
            specialAttack: 0,
            specialDefense: 0,
            speed: 0,
        },
        statStages: createInitialStatStages(),
    } as BattleCombatant;
}

function createEmptyMoveEffect(): RenderedMoveEffect {
    return {
        moveName: EMPTY_MOVE_EFFECT.moveName,
        moveType: EMPTY_MOVE_EFFECT.moveType,
        moveCategory: EMPTY_MOVE_EFFECT.moveCategory,
        boostStat: EMPTY_MOVE_EFFECT.boostStat,
        from: { x: 0, y: 0 },
        to: { x: 0, y: 0 },
        elapsed: 0,
        duration: 0,
    };
}

function resolveCombatantFromParty(
    party: readonly BattleCombatant[],
    index: number
): BattleCombatant {
    if (!Array.isArray(party) || party.length === 0) {
        return createEmptyCombatant();
    }
    const safeIndex = readFiniteNumber(index, -1);
    if (safeIndex >= 0 && safeIndex < party.length) {
        const candidate = party[safeIndex];
        if (isRecord(candidate)) {
            return candidate as unknown as BattleCombatant;
        }
    }
    return createEmptyCombatant();
}

function hasPendingChoiceValue(choice: unknown): choice is string {
    return typeof choice === "string" && choice.trim().length > 0;
}

export abstract class BattleSceneCore {
    protected engine: Engine;
    protected music = new BattleMusicController();
    protected assets = new AssetLoader();
    protected simulator = new PokemonShowdownSimulator();
    protected turnPhases = new BattleTurnPhases();
    protected simulatorRequest: SimulatorRequest = {} as SimulatorRequest;
    protected hasSimulatorRequest = false;
    protected readonly ruleset: BattleRuleset;
    protected readonly initialPlayerParty: BattleCombatant[];
    protected readonly initialEnemyParty: BattleCombatant[];
    protected readonly playerLabel: string;
    protected readonly enemyLabel: string;
    protected readonly remoteOpponent: boolean;
    protected playerParty: BattleCombatant[] = [];
    protected enemyParty: BattleCombatant[] = [];
    protected activePlayerIndex = 0;
    protected activePlayerSecondIndex = -1;
    protected activeEnemyIndex = 0;
    protected activeEnemySecondIndex = -1;
    protected currentRequestSlot = 0;
    protected pendingChoices: string[] = [];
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
    protected activeMoveEffect: RenderedMoveEffect = createEmptyMoveEffect();
    protected activeMoveAnimation: QueuedMoveAnimation = {} as QueuedMoveAnimation;
    protected hasActiveMoveAnimation = false;
    protected moveAnimationQueue: QueuedMoveAnimation[] = [];
    protected currentProtocolMove: QueuedMoveAnimation = {} as QueuedMoveAnimation;
    protected hasCurrentProtocolMove = false;
    protected deferredBattleRequest: DeferredBattleRequest = {} as DeferredBattleRequest;
    protected hasDeferredBattleRequest = false;
    protected deferredRequestSync: () => void = () => { };
    protected hasDeferredRequestSync = false;
    protected phase: BattlePhase = "choosing";
    protected selectedMoveIndex = 0;
    protected statusMessage = "Escolhe um golpe!";

    protected introTimer = 0;
    protected victoryElapsed = 0;

    protected currentTurn = 0;

    protected terrainStartTurn = 0;
    protected terrainDuration = 0;

    protected activeTerrain: BattleTerrain = "none";
    protected terrainElapsed = 0;

    protected winnerSide: "player" | "enemy" | "none" = "none";
    protected canvasPointerTarget: HTMLCanvasElement | null = null;
    protected hasCanvasPointerTarget = false;

    constructor(
        engine: Engine,
        playerParty: BattleCombatant | BattleCombatant[],
        enemyParty: BattleCombatant | BattleCombatant[],
        options: {
            playerName: string;
            enemyName: string;
            ruleset: BattleRuleset;
            remoteOpponent: boolean;
        }
    ) {
        this.engine = engine;
        const normalizedPlayerParty = Array.isArray(playerParty)
            ? playerParty
            : [playerParty];
        const normalizedEnemyParty = Array.isArray(enemyParty)
            ? enemyParty
            : [enemyParty];
        this.initialPlayerParty = cloneParty(normalizedPlayerParty);
        this.initialEnemyParty = cloneParty(normalizedEnemyParty);

        this.playerLabel = readNonEmptyString(options.playerName, "Jogador");
        this.enemyLabel = readNonEmptyString(options.enemyName, "Oponente");
        this.remoteOpponent = Boolean(options.remoteOpponent);

        const rawFormat =
            isRecord(options.ruleset) && typeof options.ruleset.format === "string"
                ? options.ruleset.format
                : DEFAULT_BATTLE_RULESET.format;
        const rawGen =
            isRecord(options.ruleset)
                ? readFiniteNumber(
                    options.ruleset.generation,
                    DEFAULT_BATTLE_RULESET.generation
                )
                : DEFAULT_BATTLE_RULESET.generation;
        const rawLevel =
            isRecord(options.ruleset)
                ? readFiniteNumber(
                    options.ruleset.level,
                    DEFAULT_BATTLE_RULESET.level
                )
                : DEFAULT_BATTLE_RULESET.level;

        this.ruleset = {
            generation: rawGen,
            format: rawFormat === "doubles" ? "doubles" : "singles",
            level: rawLevel,
        };
    }

    protected setTerrain(
        terrain: BattleTerrain,
        duration: number = 5
    ): void {
        if (this.activeTerrain === terrain) return;

        this.activeTerrain = terrain;
        this.terrainElapsed = 0;

        if (terrain === "none") {
            this.terrainStartTurn = 0;
            this.terrainDuration = 0;
            return;
        }

        this.terrainStartTurn = Math.max(1, this.currentTurn);
        this.terrainDuration = duration;
    }

    protected get terrainRemainingTurns(): number {
        if (this.activeTerrain === "none") return 0;

        const elapsedTurns = Math.max(
            0,
            this.currentTurn - this.terrainStartTurn
        );

        return Math.max(
            0,
            this.terrainDuration - elapsedTurns
        );
    }

    protected get isDoublesFormat(): boolean {
        return this.ruleset.format === "doubles";
    }

    protected get player(): BattleCombatant {
        const primary = resolveCombatantFromParty(
            this.playerParty,
            this.activePlayerIndex
        );
        if (readNonEmptyString(primary.name, "").length > 0) {
            return primary;
        }
        return resolveCombatantFromParty(this.playerParty, 0);
    }

    protected get enemy(): BattleCombatant {
        const primary = resolveCombatantFromParty(
            this.enemyParty,
            this.activeEnemyIndex
        );
        if (readNonEmptyString(primary.name, "").length > 0) {
            return primary;
        }
        return resolveCombatantFromParty(this.enemyParty, 0);
    }

    protected get playerSecond(): BattleCombatant {
        if (!this.isDoublesFormat || this.activePlayerSecondIndex < 0) {
            return createEmptyCombatant();
        }
        return resolveCombatantFromParty(
            this.playerParty,
            this.activePlayerSecondIndex
        );
    }

    protected get enemySecond(): BattleCombatant {
        if (!this.isDoublesFormat || this.activeEnemySecondIndex < 0) {
            return createEmptyCombatant();
        }
        return resolveCombatantFromParty(
            this.enemyParty,
            this.activeEnemySecondIndex
        );
    }

    protected setCurrentTurn(turn: number): void {
        if (!Number.isInteger(turn) || turn <= 0) return;

        if (turn <= this.currentTurn) return;

        this.currentTurn = turn;
        
        console.log("[Battle Turn]", {
            turn: this.currentTurn,
            terrain: this.activeTerrain,
            remaining: this.terrainRemainingTurns,
        });
    }

    protected get choosingPokemon(): BattleCombatant {
        if (this.currentRequestSlot === 1) {
            if (
                this.isDoublesFormat &&
                this.activePlayerSecondIndex >= 0 &&
                this.activePlayerSecondIndex < this.playerParty.length
            ) {
                return resolveCombatantFromParty(
                    this.playerParty,
                    this.activePlayerSecondIndex
                );
            }
            for (let idx = 0; idx < this.playerParty.length; idx += 1) {
                if (idx !== this.activePlayerIndex) {
                    const candidate = resolveCombatantFromParty(
                        this.playerParty,
                        idx
                    );
                    if (readFiniteNumber(candidate.currentHp, 0) > 0) {
                        return candidate;
                    }
                }
            }
        }
        return this.player;
    }

    protected get activePlayerIndexes(): number[] {
        const safePrimary =
            this.activePlayerIndex >= 0 ? this.activePlayerIndex : 0;
        if (
            this.isDoublesFormat &&
            this.activePlayerSecondIndex >= 0 &&
            this.activePlayerSecondIndex !== safePrimary
        ) {
            return [safePrimary, this.activePlayerSecondIndex];
        }
        return [safePrimary];
    }

    protected get activeEnemyIndexes(): number[] {
        const safePrimary =
            this.activeEnemyIndex >= 0 ? this.activeEnemyIndex : 0;
        if (
            this.isDoublesFormat &&
            this.activeEnemySecondIndex >= 0 &&
            this.activeEnemySecondIndex !== safePrimary
        ) {
            return [safePrimary, this.activeEnemySecondIndex];
        }
        return [safePrimary];
    }

    protected resolvePartyIndexFromRequestEntry(entry: unknown): number {
        if (!isRecord(entry)) return -1;
        const ident = readNonEmptyString(entry.ident, "");
        const name = ident.slice(ident.indexOf(":") + 1).trim().toLowerCase();
        if (!name) return -1;
        const matches = this.playerParty.map((member, index) =>
            member.name.trim().toLowerCase() === name ? index : -1
        ).filter(index => index >= 0);
        return matches.length === 1 ? matches[0] : -1;
    }

    protected resolvePartyIndexFromSimulatorSlot(slot: number): number {
        if (!this.hasSimulatorRequest || !Number.isInteger(slot) || slot < 0) return -1;
        const request = this.simulatorRequest;
        if (!isRecord(request) || !isRecord(request.side) || !Array.isArray(request.side.pokemon)) return -1;
        return this.resolvePartyIndexFromRequestEntry(request.side.pokemon[slot]);
    }

    protected get pendingPlayerSwitches(): PendingPlayerSwitch[] {
        if (this.phase === "executing") return [];
        const switches: PendingPlayerSwitch[] = [];
        this.pendingChoices.forEach((choice, slot) => {
            if (!hasPendingChoiceValue(choice)) return;
            const match = /^switch (\d+)$/.exec(choice.trim());
            if (!match) return;
            const partyIndex = this.resolvePartyIndexFromSimulatorSlot(Number(match[1]) - 1);
            if (partyIndex >= 0) switches.push({ slot, partyIndex });
        });
        return switches;
    }

    protected get displayedMoves(): BattleMove[] {
        if (this.phase === "targeting") {
            const options = Array.isArray(this.targetOptions)
                ? this.targetOptions
                : [];
            const mappedTargets: BattleMove[] = [];
            for (let index = 0; index < options.length; index += 1) {
                const target = options[index];
                mappedTargets.push({
                    id: `target-${index}`,
                    name: readNonEmptyString(target.name, ""),
                    type: "normal",
                    category: "status",
                    power: 0,
                    accuracy: 100,
                    priority: 0,
                    target: "selected-pokemon",
                    pp: 1,
                    maxPp: 1,
                    description: "Selecionar este alvo.",
                    selfBoost: {
                        stat: "attack",
                        stages: 0,
                    },
                    selfBoosts: [],
                    targetDebuff: {
                        stat: "attack",
                        stages: 0,
                        chance: 0,
                    },
                    targetDebuffs: [],
                    statusEffect: {
                        status: "poison",
                        chance: 0,
                        target: "enemy",
                    },
                    healRatio: 0,
                    drainRatio: 0,
                    recoilRatio: 0,
                    minHits: 0,
                    maxHits: 0,
                    criticalStage: 0,
                    disabled: false,
                });
            }
            return mappedTargets;
        }
        const activeChooser = this.choosingPokemon;
        return Array.isArray(activeChooser.moves) ? activeChooser.moves : [];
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


        this.currentTurn = 0;
        this.activeTerrain = "none";
        this.terrainElapsed = 0;

        this.terrainStartTurn = 0;
        this.terrainDuration = 0;

        this.simulatorRequest = {} as SimulatorRequest;
        this.hasSimulatorRequest = false;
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
            this.isDoublesFormat && this.playerParty.length > 1 ? 1 : -1;
        this.activeEnemyIndex = 0;
        this.activeEnemySecondIndex =
            this.isDoublesFormat && this.enemyParty.length > 1 ? 1 : -1;
        this.shake = { player: [0, 0], enemy: [0, 0] };
        this.attackTimer = { player: [0, 0], enemy: [0, 0] };
        this.activeMoveEffect = createEmptyMoveEffect();
        this.activeMoveAnimation = {} as QueuedMoveAnimation;
        this.hasActiveMoveAnimation = false;
        this.moveAnimationQueue = [];
        this.currentProtocolMove = {} as QueuedMoveAnimation;
        this.hasCurrentProtocolMove = false;
        this.deferredBattleRequest = {} as DeferredBattleRequest;
        this.hasDeferredBattleRequest = false;
        this.deferredRequestSync = () => { };
        this.hasDeferredRequestSync = false;
        this.phase = "choosing";
        this.selectedMoveIndex = 0;
        this.introTimer = INTRO_VIGNETTE_DURATION;

        this.victoryElapsed = 0;
        this.winnerSide = "none";

        const firstPlayer = resolveCombatantFromParty(this.playerParty, 0);
        const firstPlayerName = readNonEmptyString(firstPlayer.name, "");
        this.statusMessage =
            firstPlayerName.length > 0
                ? `O que ${firstPlayerName} vai fazer?`
                : "Sem Pokémon na equipe!";
        this.emitBattleState();
    }

    protected buildBattleStatePayload(): BattleStateEventPayload {
        const activePlayer = this.player;
        const activeEnemy = this.enemy;

        const rawSecondPlayerIndex = readFiniteNumber(
            this.activePlayerSecondIndex,
            -1
        );
        const hasSecondPlayer =
            this.isDoublesFormat &&
            rawSecondPlayerIndex >= 0 &&
            rawSecondPlayerIndex < this.playerParty.length &&
            rawSecondPlayerIndex !== this.activePlayerIndex;
        const secondPlayer = hasSecondPlayer
            ? resolveCombatantFromParty(this.playerParty, rawSecondPlayerIndex)
            : createEmptyCombatant();

        const rawSecondEnemyIndex = readFiniteNumber(
            this.activeEnemySecondIndex,
            -1
        );
        const hasSecondEnemy =
            this.isDoublesFormat &&
            rawSecondEnemyIndex >= 0 &&
            rawSecondEnemyIndex < this.enemyParty.length &&
            rawSecondEnemyIndex !== this.activeEnemyIndex;
        const secondEnemy = hasSecondEnemy
            ? resolveCombatantFromParty(this.enemyParty, rawSecondEnemyIndex)
            : createEmptyCombatant();

        const resolvedWinner: "player" | "enemy" | "none" =
            this.winnerSide === "player" || this.winnerSide === "enemy"
                ? this.winnerSide
                : "none";

        const playerSummaryIndexes: number[] = [];
        const currentPlayerActives = this.activePlayerIndexes;
        for (let i = 0; i < currentPlayerActives.length; i += 1) {
            playerSummaryIndexes.push(currentPlayerActives[i]);
        }
        const pendingSwitches = this.pendingPlayerSwitches;
        for (let i = 0; i < pendingSwitches.length; i += 1) {
            playerSummaryIndexes.push(pendingSwitches[i].partyIndex);
        }

        const shakePlayer0 = readFiniteNumber(this.shake.player[0], 0);
        const shakePlayer1 = readFiniteNumber(this.shake.player[1], 0);
        const shakeEnemy0 = readFiniteNumber(this.shake.enemy[0], 0);
        const shakeEnemy1 = readFiniteNumber(this.shake.enemy[1], 0);

        const attackPlayer0 = readFiniteNumber(this.attackTimer.player[0], 0);
        const attackPlayer1 = readFiniteNumber(this.attackTimer.player[1], 0);
        const attackEnemy0 = readFiniteNumber(this.attackTimer.enemy[0], 0);
        const attackEnemy1 = readFiniteNumber(this.attackTimer.enemy[1], 0);

        return {
            currentTurn: this.currentTurn,
            activeTerrain: this.activeTerrain,
            terrainElapsed: this.terrainElapsed,
            terrainRemainingTurns: this.terrainRemainingTurns,
            isDoubles: this.isDoublesFormat,
            activeMoveEffect: { ...this.activeMoveEffect, from: { ...this.activeMoveEffect.from }, to: { ...this.activeMoveEffect.to } },
            phase: this.phase,
            turnPhase: this.turnPhases.phase,
            moves: this.displayedMoves,
            selectedMoveIndex: readFiniteNumber(this.selectedMoveIndex, 0),
            canvasControlsVisible: true,
            playerHp: readFiniteNumber(activePlayer.currentHp, 0),
            playerMaxHp: readFiniteNumber(activePlayer.maxHp, 0),
            playerStatStages: activePlayer.statStages,
            playerSecondHp: hasSecondPlayer
                ? readFiniteNumber(secondPlayer.currentHp, 0)
                : 0,
            playerSecondMaxHp: hasSecondPlayer
                ? readFiniteNumber(secondPlayer.maxHp, 0)
                : 0,
            enemyHp: readFiniteNumber(activeEnemy.currentHp, 0),
            enemyTypes: Array.isArray(activeEnemy.types)
                ? activeEnemy.types
                : [],
            enemyMaxHp: readFiniteNumber(activeEnemy.maxHp, 0),
            enemySecondHp: hasSecondEnemy
                ? readFiniteNumber(secondEnemy.currentHp, 0)
                : 0,
            enemySecondMaxHp: hasSecondEnemy
                ? readFiniteNumber(secondEnemy.maxHp, 0)
                : 0,
            playerParty: toPartySummary(this.playerParty, playerSummaryIndexes),
            enemyParty: toPartySummary(this.enemyParty, this.activeEnemyIndexes),
            playerActiveIndexes: this.activePlayerIndexes,
            enemyActiveIndexes: this.activeEnemyIndexes,
            shake: {
                player: [shakePlayer0, shakePlayer1],
                enemy: [shakeEnemy0, shakeEnemy1],
            },
            attackTimer: {
                player: [attackPlayer0, attackPlayer1],
                enemy: [attackEnemy0, attackEnemy1],
            },
            introTimer: readFiniteNumber(this.introTimer, 0),
            victoryElapsed: readFiniteNumber(this.victoryElapsed, 0),
            winnerSide: resolvedWinner,
            message: readNonEmptyString(this.statusMessage, ""),
        };
    }

    protected emitBattleState(): void {
        this.engine.events.emit("battle:state", this.buildBattleStatePayload());
    }

    protected abstract updateRequestedMoves(slot: number): void;
}