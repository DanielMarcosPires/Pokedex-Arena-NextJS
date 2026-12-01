import type { Scene } from "@/game/engine/scene/Scene";
import type { Engine } from "@/game/engine/core/Engine";
import { AssetLoader } from "@/game/engine/graphics/AssetLoader";
import {
    applyEndOfTurnStatusDamage,
    checkCanActBeforeMove,
    clearTurnProtection,
    createProtectionTracker,
    getMoveTurnOrder,
    registerMoveForProtection,
    resolveAttack,
    type BattleMove,
} from "../battle/BattleRules";
import {
    applySelfBoost,
    cloneParty,
    createInitialStatStages,
    type BattleCombatant,
    type PartySlotSummary,
} from "../battle/BattleStats";

import { TurnQueue } from "../battle/queue/TurnQueue";
import { createAttackSteps, createReturnToChoosingStep } from "./battleSteps";
import { resolveFaintOutcome, toPartySummary } from "./battleParty";
import { readChoosingInput } from "./emitBattleState/battleInput";
import {
    BattleSide,
    getBattleCanvasControlLayout,
    renderBattleScene,
    RenderedMoveEffect,
} from "../battle/BattleRenderer";
import { BattleMusicController } from "../battle/BattleMusic";
import { renderBattleVignette } from "../battle/BattleIntroVignette";
import { renderBattleVictoryVignette } from "../battle/BattleVictoryVignette";
import {
    playHitEffectivenessAudio,
    playMoveAudio,
    playStatusAudio,
} from "../battle/BattleSoundEffects";

type BattlePhase = "choosing" | "executing" | "switching" | "finished";
export type CanvasPokeballState = "available" | "active" | "fainted" | "empty";

const MAX_PARTY_SLOTS = 6;
const INTRO_VIGNETTE_DURATION = 2; // 00:02 até abrir a vinheta

// Ajuste loopStart (e loopEnd, se quiser) com o ponto exato do áudio em segundos
const BATTLE_2V2_MUSIC = {
    src: "/audio/Battle_1v1.mp3",
    volume: 0.50,
    startAt: 0,
    loopStart: 11,     // 00:11 em segundos
    loopEnd: 175,    // 02:55 em segundos
};
const BATTLE_1V1_MUSIC = {
    src: "/audio/Battle_2v2.m4a",
    volume: 0.35,
    startAt:0,
    loopStart: 13,
    loopEnd: 102,
};
const VICTORY_MUSIC = {
    src: "/audio/Trainer Victory.m4a",
    volume: 0.15,
    loopStart: 0,
    loopEnd: undefined as number | undefined,
};

const DEFAULT_MOVE: BattleMove = {
    id: "tackle",
    name: "Tackle",
    type: "normal",
    category: "physical",
    power: 40,
    accuracy: 100,
    description: "Investida física direta contra o alvo.",
};

function buildPokeballSlots(
    party: BattleCombatant[],
    activeIndex: number
): CanvasPokeballState[] {
    return Array.from({ length: MAX_PARTY_SLOTS }, (_, index) => {
        const member = party[index];
        if (!member) return "empty";
        if (member.currentHp <= 0) return "fainted";
        return index === activeIndex ? "active" : "available";
    });
}

function getLeaderArtworkSrc(leader?: BattleCombatant): string {
    if (!leader) return "";
    const anyLeader = leader as BattleCombatant & { id?: string | number; serialId?: string | number };
    const rawId = String(anyLeader.id ?? anyLeader.serialId ?? "").trim();
    if (/^\d+$/.test(rawId)) {
        return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${rawId}.png`;
    }
    return leader.spriteUrl || "";
}

export class BattleScene implements Scene {
    private engine: Engine;
    private music = new BattleMusicController();
    private assets = new AssetLoader();
    private turnQueue = new TurnQueue();
    private readonly initialPlayerParty: BattleCombatant[];
    private readonly initialEnemyParty: BattleCombatant[];
    private readonly playerLabel: string;
    private readonly enemyLabel: string;
    private playerParty: BattleCombatant[] = [];
    private enemyParty: BattleCombatant[] = [];
    private activePlayerIndex = 0;
    private activeEnemyIndex = 0;
    private shake: Record<BattleSide, number> = { player: 0, enemy: 0 };
    private attackTimer: Record<BattleSide, number> = { player: 0, enemy: 0 };
    private protection = {
        player: createProtectionTracker(),
        enemy: createProtectionTracker(),
    };
    private activeMoveEffect: RenderedMoveEffect | null = null;
    private phase: BattlePhase = "choosing";
    private selectedMoveIndex = 0;
    private statusMessage = "Escolhe um golpe!";
    private introTimer = 0;
    private victoryElapsed = 0;
    private winnerSide: "player" | "enemy" | null = null;
    private canvasPointerTarget: HTMLCanvasElement | null = null;

    constructor(
        engine: Engine,
        playerParty: BattleCombatant | BattleCombatant[],
        enemyParty: BattleCombatant | BattleCombatant[],
        options?: { playerName?: string; enemyName?: string }
    ) {
        this.engine = engine;
        this.initialPlayerParty = cloneParty(Array.isArray(playerParty) ? playerParty : [playerParty]);
        this.initialEnemyParty = cloneParty(Array.isArray(enemyParty) ? enemyParty : [enemyParty]);
        this.playerLabel = options?.playerName?.trim() || "Jogador";
        this.enemyLabel = options?.enemyName?.trim() || "Oponente";
    }

    private get player(): BattleCombatant {
        return this.playerParty[this.activePlayerIndex] ?? this.playerParty[0];
    }

    private get enemy(): BattleCombatant {
        return this.enemyParty[this.activeEnemyIndex] ?? this.enemyParty[0];
    }

    private startBattleMusic(): void {
        this.music.playLoop(BATTLE_1V1_MUSIC.src, {
            volume: BATTLE_1V1_MUSIC.volume,
            startAt: BATTLE_1V1_MUSIC.startAt,
            loopStart: BATTLE_1V1_MUSIC.loopStart,
            loopEnd: BATTLE_1V1_MUSIC.loopEnd,
        });
    }

    async init(): Promise<void> {
        this.resetBattleState();
        this.startBattleMusic();

        this.canvasPointerTarget = this.engine.canvasElement;
        this.canvasPointerTarget.addEventListener(
            "pointerdown",
            this.handleCanvasPointer
        );

        const playerLeaderSrc = getLeaderArtworkSrc(this.playerParty[0]) || this.playerParty[0]?.spriteUrl;
        const enemyLeaderSrc = getLeaderArtworkSrc(this.enemyParty[0]) || this.enemyParty[0]?.spriteUrl;

        const entries = [
            ...this.playerParty.map((p, i) => ({ key: `player_${i}`, src: p.spriteUrl, crossOrigin: "anonymous" })),
            ...this.enemyParty.map((e, i) => ({ key: `enemy_${i}`, src: e.spriteUrl, crossOrigin: "anonymous" })),
            ...(playerLeaderSrc ? [{ key: "vignette_player_leader", src: playerLeaderSrc, crossOrigin: "anonymous" }] : []),
            ...(enemyLeaderSrc ? [{ key: "vignette_enemy_leader", src: enemyLeaderSrc, crossOrigin: "anonymous" }] : []),
        ].filter((e) => Boolean(e.src));

        await this.assets.loadImages(entries);
        this.emitBattleState();
    }

    restart(): void {
        this.resetBattleState();
        this.startBattleMusic();
    }

    selectMove(index: number): void {
        if (this.introTimer > 0) return;
        if (this.phase !== "choosing" || index < 0 || index >= this.player.moves.length) return;
        this.selectedMoveIndex = index;
        this.startTurn(this.player.moves[index]);
    }

    requestPlayerSwitch(): void {
        if (this.introTimer > 0) return;
        if (this.phase !== "choosing" && this.phase !== "switching") return;
        this.engine.events.emit("battle:switch-request", undefined);
    }

    private handleCanvasPointer = (event: PointerEvent): void => {
        const canvas = event.currentTarget as HTMLCanvasElement;
        const rect = canvas.getBoundingClientRect();
        const scale = Math.min(
            rect.width / canvas.width,
            rect.height / canvas.height
        );
        if (scale <= 0) return;

        const renderedWidth = canvas.width * scale;
        const renderedHeight = canvas.height * scale;
        const offsetX = (rect.width - renderedWidth) / 2;
        const offsetY = (rect.height - renderedHeight) / 2;
        const localX = event.clientX - rect.left - offsetX;
        const localY = event.clientY - rect.top - offsetY;
        if (
            localX < 0 ||
            localX > renderedWidth ||
            localY < 0 ||
            localY > renderedHeight
        ) {
            return;
        }

        const x = localX / scale;
        const y = localY / scale;
        const layout = getBattleCanvasControlLayout(
            canvas.width,
            canvas.height,
            this.player?.moves.length ?? 0,
            this.phase
        );
        const moveIndex = layout.moveRects.findIndex(
            (rect) =>
                x >= rect.x &&
                x <= rect.x + rect.width &&
                y >= rect.y &&
                y <= rect.y + rect.height
        );
        if (moveIndex >= 0) {
            this.selectMove(moveIndex);
            return;
        }

        const switchRect = layout.switchRect;
        if (
            switchRect &&
            x >= switchRect.x &&
            x <= switchRect.x + switchRect.width &&
            y >= switchRect.y &&
            y <= switchRect.y + switchRect.height
        ) {
            this.requestPlayerSwitch();
            return;
        }

        const restartRect = layout.restartRect;
        if (
            restartRect &&
            x >= restartRect.x &&
            x <= restartRect.x + restartRect.width &&
            y >= restartRect.y &&
            y <= restartRect.y + restartRect.height
        ) {
            this.restart();
        }
    };

    switchPlayerPokemon(targetIndex: number): void {
        if (this.introTimer > 0) return;
        if (this.phase !== "choosing" && this.phase !== "switching") return;
        if (targetIndex < 0 || targetIndex >= this.playerParty.length || targetIndex === this.activePlayerIndex) return;
        const target = this.playerParty[targetIndex];
        if (!target || target.currentHp <= 0) return;

        const wasForced = this.phase === "switching";
        this.activePlayerIndex = targetIndex;
        this.selectedMoveIndex = 0;
        this.protection.player = createProtectionTracker();
        this.turnQueue.reset();

        if (wasForced) {
            this.phase = "choosing";
            this.statusMessage = `Vai, ${target.name}! O que ${target.name} vai fazer?`;
            this.emitBattleState();
            return;
        }

        const enemyMove = this.enemy.moves[Math.floor(Math.random() * this.enemy.moves.length)] ?? DEFAULT_MOVE;
        this.statusMessage = `${target.name} entrou em campo!`;
        this.phase = "executing";
        this.turnQueue.setSteps(
            [
                { duration: 0.6, execute: () => { } },
                ...this.buildAttackSteps("enemy", enemyMove),
                {
                    duration: 0.5,
                    execute: () => {
                        this.applyEndOfTurnStatus();
                    },
                },
                { duration: 0.01, execute: () => this.endTurnProtection() },
                this.buildReturnStep(),
            ],
            true
        );
    }

    private endTurnProtection(): void {
        clearTurnProtection(this.protection.player);
        clearTurnProtection(this.protection.enemy);
    }

    private applyEndOfTurnStatus(): boolean {
        const sides: BattleSide[] = ["player", "enemy"];

        for (const side of sides) {
            const combatant = side === "player" ? this.player : this.enemy;
            if (!combatant || combatant.currentHp <= 0) continue;

            const statusResult = applyEndOfTurnStatusDamage(combatant);
            if (!statusResult) continue;

            this.shake[side] = 0.25;
            playStatusAudio(statusResult.status, 0.85);
            this.statusMessage = statusResult.message;
            this.emitBattleState();

            if (combatant.currentHp <= 0) {
                this.handleFaint(side);
                return true;
            }
        }

        return false;
    }

    private buildReturnStep() {
        return createReturnToChoosingStep(
            () => this.phase,
            () => this.player?.name,
            (msg: string) => {
                this.endTurnProtection();
                this.phase = "choosing";
                this.statusMessage = msg;
            },
            () => this.emitBattleState()
        );
    }

    private buildAttackSteps(actorSide: BattleSide, move: BattleMove) {
        return createAttackSteps(actorSide, move, {
            getCombatant: (side: BattleSide) => (side === "player" ? this.player : this.enemy),
            setStatusMessage: (msg: string) => (this.statusMessage = msg),
            setAttackTimer: (side: BattleSide, duration: number) => (this.attackTimer[side] = duration),
            setActiveMoveEffect: (effect: RenderedMoveEffect | null) => (this.activeMoveEffect = effect),
            onStartMove: (_side: BattleSide, atk: BattleCombatant, m: BattleMove) => {
                const isSleepingWithoutWaking =
                    atk.status === "sleep" && (atk.sleepTurns ?? 0) > 1;
                if (isSleepingWithoutWaking) {
                    return;
                }
                playMoveAudio(m, 0.8);
            },
            onApplyResult: (
                defSide: BattleSide,
                atk: BattleCombatant,
                def: BattleCombatant,
                m: BattleMove,
                label: string
            ) => this.applyAttackResult(actorSide, defSide, atk, def, m, label),
            emitState: () => this.emitBattleState(),
        });
    }

    private resetBattleState(): void {
        this.playerParty = cloneParty(this.initialPlayerParty);
        this.enemyParty = cloneParty(this.initialEnemyParty);
        this.activePlayerIndex = 0;
        this.activeEnemyIndex = 0;
        this.shake = { player: 0, enemy: 0 };
        this.attackTimer = { player: 0, enemy: 0 };
        this.protection = {
            player: createProtectionTracker(),
            enemy: createProtectionTracker(),
        };
        this.activeMoveEffect = null;
        this.phase = "choosing";
        this.selectedMoveIndex = 0;
        this.introTimer = INTRO_VIGNETTE_DURATION;
        this.victoryElapsed = 0;
        this.winnerSide = null;
        this.turnQueue.reset();
        this.statusMessage = this.player ? `O que ${this.player.name} vai fazer?` : "Sem Pokémon na equipe!";
        this.emitBattleState();
    }

    private startTurn(playerMove: BattleMove): void {
        if (this.phase !== "choosing") return;
        const enemyMove = this.enemy.moves[Math.floor(Math.random() * this.enemy.moves.length)] ?? DEFAULT_MOVE;
        const order = getMoveTurnOrder(this.player, this.enemy, playerMove, enemyMove);
        const firstSide = order.first as BattleSide;
        const secondSide = order.second as BattleSide;

        this.phase = "executing";
        this.turnQueue.setSteps(
            [
                ...this.buildAttackSteps(firstSide, firstSide === "player" ? playerMove : enemyMove),
                ...this.buildAttackSteps(secondSide, secondSide === "player" ? playerMove : enemyMove),
                {
                    duration: 0.5,
                    execute: () => {
                        this.applyEndOfTurnStatus();
                    },
                },
                this.buildReturnStep(),
            ],
            true
        );
    }

    private applyAttackResult(
        attackerSide: BattleSide,
        defenderSide: BattleSide,
        attacker: BattleCombatant,
        defender: BattleCombatant,
        move: BattleMove,
        defenderLabel: string
    ): void {
        if (attacker.currentHp <= 0 || defender.currentHp <= 0) {
            return;
        }

        const preMove = checkCanActBeforeMove(attacker);
        if (!preMove.canAct) {
            this.statusMessage = preMove.message ?? `${attacker.name} não conseguiu agir!`;
            this.emitBattleState();
            return;
        }

        const wakePrefix =
            preMove.statusCleared && preMove.message ? `${preMove.message} ` : "";

        const attackerTracker = this.protection[attackerSide];
        const defenderTracker = this.protection[defenderSide];
        const moveSlug = (move.name || "").trim().toLowerCase();

        if (moveSlug === "protect" || moveSlug === "detect") {
            const { succeeded } = registerMoveForProtection(attackerTracker, moveSlug);
            this.statusMessage =
                wakePrefix +
                (succeeded
                    ? `${attacker.name} preparou uma proteção para este turno!`
                    : `${attacker.name} tentou usar ${move.name}, mas falhou!`);
            this.emitBattleState();
            return;
        }

        // Se usou qualquer outro golpe diferente de Protect/Detect, zera a sequência consecutiva
        registerMoveForProtection(attackerTracker, moveSlug);

        if (move.category === "status" && move.selfBoost) {
            this.statusMessage =
                wakePrefix +
                applySelfBoost(attacker, move.selfBoost.stat, move.selfBoost.stages);
            this.emitBattleState();
            return;
        }

        const result = resolveAttack(attacker, defender, move, {
            defenderProtected: defenderTracker.protectedThisTurn,
        });

        const appendSecondaryEffects = (parts: string[]) => {
            if (result.debuffedStat) {
                parts.push(`${result.debuffedStat} de ${defenderLabel} caiu!`);
            }
            if (result.healedAmount && result.healedAmount > 0) {
                attacker.currentHp = Math.min(
                    attacker.maxHp,
                    attacker.currentHp + result.healedAmount
                );
                parts.push(`${attacker.name} recuperou ${result.healedAmount} HP!`);
            }
            if (result.recoilDamage) {
                attacker.currentHp = Math.max(0, attacker.currentHp - result.recoilDamage);
                parts.push(`${attacker.name} sofreu ${result.recoilDamage} de recuo!`);
            }
            if (result.appliedStatus) {
                playStatusAudio(result.appliedStatus, 0.85);
            }
            if (result.statusReason) {
                parts.push(result.statusReason);
            }
        };

        if (!result.hit) {
            this.statusMessage = `${wakePrefix}O ataque de ${attacker.name} falhou!`;
        } else if (result.blockedByProtect) {
            this.statusMessage = `${wakePrefix}${defenderLabel} se protegeu do ataque de ${attacker.name}!`;
        } else if (move.category === "status") {
            const parts: string[] = [`${attacker.name} usou ${move.name}!`];
            appendSecondaryEffects(parts);
            this.statusMessage = wakePrefix + parts.join(" ");
        } else if (result.effectiveness === 0) {
            this.statusMessage = `${wakePrefix}Não teve efeito em ${defenderLabel}!`;
        } else {
            defender.currentHp = Math.max(0, defender.currentHp - result.damage);
            this.shake[defenderSide] = result.isCritical
                ? 0.5
                : move.power >= 80
                    ? 0.45
                    : 0.3;

            if (result.damage > 0) {
                playHitEffectivenessAudio(result.effectiveness, 0.8);
            }

            const parts: string[] = [
                `${attacker.name} causou ${result.damage} de dano em ${defenderLabel}!`,
            ];
            if (result.isCritical) parts.push("Golpe crítico!");
            if (result.effectiveness > 1) parts.push("É super efetivo!");
            else if (result.effectiveness < 1) parts.push("Não é muito efetivo...");

            appendSecondaryEffects(parts);
            this.statusMessage = wakePrefix + parts.join(" ");
        }

        this.emitBattleState();
        if (defender.currentHp <= 0) {
            this.handleFaint(defenderSide);
        } else if (attacker.currentHp <= 0) {
            this.handleFaint(attackerSide);
        }
    }

    private handleFaint(faintedSide: BattleSide): void {
        this.endTurnProtection();
        const outcome = resolveFaintOutcome(
            faintedSide,
            this.playerParty,
            this.enemyParty,
            this.player,
            this.enemy,
            this.activeEnemyIndex
        );
        this.statusMessage = outcome.message;

        if (outcome.kind === "enemy-switch") {
            this.activeEnemyIndex = outcome.nextIndex;
            this.protection.enemy = createProtectionTracker();
            this.turnQueue.markEndTurnAfterFaintSwitch();
        } else if (outcome.kind === "player-switch") {
            this.turnQueue.reset();
            this.phase = "switching";
        } else {
            this.turnQueue.reset();
            this.phase = "finished";
            this.victoryElapsed = 0;

            const playerHasAlive = this.playerParty.some((member) => member.currentHp > 0);
            this.winnerSide = playerHasAlive ? "player" : "enemy";

            this.music.playLoop(VICTORY_MUSIC.src, {
                volume: VICTORY_MUSIC.volume,
                loopStart: VICTORY_MUSIC.loopStart,
                loopEnd: VICTORY_MUSIC.loopEnd,
            });
        }
        this.emitBattleState();
    }

    private emitBattleState(): void {
        this.engine.events.emit("battle:state", {
            phase: this.phase,
            moves: this.player?.moves ?? [],
            selectedMoveIndex: this.selectedMoveIndex,
            canvasControlsVisible: true,
            playerHp: this.player?.currentHp ?? 0,
            playerMaxHp: this.player?.maxHp ?? 100,
            playerStatStages: this.player?.statStages ?? createInitialStatStages(),
            enemyHp: this.enemy?.currentHp ?? 0,
            enemyTypes: this.enemy?.types ?? [],
            enemyMaxHp: this.enemy?.maxHp ?? 100,
            playerParty: toPartySummary(this.playerParty, this.activePlayerIndex),
            enemyParty: toPartySummary(this.enemyParty, this.activeEnemyIndex),
            message: this.statusMessage,
        });
    }

    private tickTimers(dt: number): void {
        this.shake.player = Math.max(0, this.shake.player - dt);
        this.shake.enemy = Math.max(0, this.shake.enemy - dt);
        this.attackTimer.player = Math.max(0, this.attackTimer.player - dt);
        this.attackTimer.enemy = Math.max(0, this.attackTimer.enemy - dt);
        if (this.activeMoveEffect) {
            this.activeMoveEffect.elapsed += dt;
            if (this.activeMoveEffect.elapsed >= this.activeMoveEffect.duration) this.activeMoveEffect = null;
        }
    }

    update(dt: number): void {
        this.tickTimers(dt);

        if (this.phase === "finished") {
            this.victoryElapsed += dt;
            return;
        }

        if (this.introTimer > 0) {
            this.introTimer = Math.max(0, this.introTimer - dt);
            return;
        }

        if (this.phase === "choosing") {
            const action = readChoosingInput(this.engine.input, this.selectedMoveIndex, this.player.moves.length);
            if (action.type === "select") {
                this.selectedMoveIndex = action.index;
                this.emitBattleState();
            } else if (action.type === "confirm") {
                this.startTurn(this.player.moves[this.selectedMoveIndex]);
            }
            return;
        }
        if (this.phase === "executing") {
            this.turnQueue.update(dt, {
                isBlocked: () => this.phase === "finished" || this.phase === "switching",
                onTurnEndedAfterSwitch: () => {
                    this.endTurnProtection();
                    this.phase = "choosing";
                    this.emitBattleState();
                },
                onQueueEmpty: () => {
                    this.endTurnProtection();
                    this.phase = "choosing";
                    this.statusMessage = `O que ${this.player.name} vai fazer?`;
                    this.emitBattleState();
                },
            });
        }
    }

    render(ctx: CanvasRenderingContext2D): void {
        renderBattleScene(ctx, this.engine, this.assets, {
            width: ctx.canvas.width,
            height: ctx.canvas.height,
            phase: this.phase,
            statusMessage: this.statusMessage,
            selectedMoveName: this.player?.moves[this.selectedMoveIndex]?.name ?? "",
            activePlayerIndex: this.activePlayerIndex,
            activeEnemyIndex: this.activeEnemyIndex,
            player: this.player,
            enemy: this.enemy,
            moves: this.player?.moves ?? [],
            selectedMoveIndex: this.selectedMoveIndex,
            playerPokeballs: buildPokeballSlots(this.playerParty, this.activePlayerIndex),
            enemyPokeballs: buildPokeballSlots(this.enemyParty, this.activeEnemyIndex),
            shake: this.shake,
            attackTimer: this.attackTimer,
            activeMoveEffect: this.activeMoveEffect,
        });

        if (this.introTimer > 0) {
            const elapsed = INTRO_VIGNETTE_DURATION - this.introTimer;
            renderBattleVignette(ctx, this.assets, {
                width: ctx.canvas.width,
                height: ctx.canvas.height,
                elapsed,
                duration: INTRO_VIGNETTE_DURATION,
                playerLeader: this.playerParty[0],
                enemyLeader: this.enemyParty[0],
                playerLabel: this.playerLabel,
                enemyLabel: this.enemyLabel,
            });
        }

        if (this.phase === "finished" && this.winnerSide) {
            const isPlayerWin = this.winnerSide === "player";
            const featuredPokemon = isPlayerWin ? this.player : this.enemy;
            renderBattleVictoryVignette(ctx, this.assets, {
                width: ctx.canvas.width,
                height: ctx.canvas.height,
                elapsed: this.victoryElapsed,
                winnerLabel: isPlayerWin ? this.playerLabel : this.enemyLabel,
                winnerSide: this.winnerSide,
                featuredPokemon,
                primaryImageKey: isPlayerWin
                    ? "vignette_player_leader"
                    : "vignette_enemy_leader",
                fallbackImageKey: isPlayerWin
                    ? `player_${this.activePlayerIndex}`
                    : `enemy_${this.activeEnemyIndex}`,
            });
        }
    }

    destroy(): void {
        this.canvasPointerTarget?.removeEventListener(
            "pointerdown",
            this.handleCanvasPointer
        );
        this.canvasPointerTarget = null;
        this.music.destroy();
        this.turnQueue.reset();
        this.assets.clear();
    }
}

export type { BattleMove, BattleCombatant, PartySlotSummary };