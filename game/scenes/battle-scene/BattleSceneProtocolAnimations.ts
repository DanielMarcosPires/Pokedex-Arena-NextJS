import { BattleSceneProtocolCombatantState } from "./BattleSceneProtocolCombatantState";
import {
    getBattleMoveForGeneration,
    toMoveId,
} from "../../battle/pokemonShowdownSimulator";
import { getArenaLayout, type BattleSide } from "../../battle/BattleRenderer";
import { playMoveAudio } from "../../battle/BattleSoundEffects";
import type { QueuedMoveAnimation } from "./types";

const FAINT_SETTLE_DELAY = 0.55;
const NOOP_DEFERRED_SYNC: () => void = () => { };

function readFiniteNum(value: unknown, fallback: number): number {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function readNonEmptyStr(value: unknown, fallback: string): string {
    if (typeof value !== "string") {
        return fallback;
    }
    const clean = value.trim();
    return clean.length > 0 ? clean : fallback;
}

function containsNumber(list: readonly number[], target: number): boolean {
    for (let i = 0; i < list.length; i += 1) {
        if (list[i] === target) {
            return true;
        }
    }
    return false;
}

function createEmptyMoveAnimation(
    side: BattleSide,
    slot: 0 | 1,
    x: number,
    y: number
): QueuedMoveAnimation {
    const move = getBattleMoveForGeneration(9, {
        move: "Struggle",
        id: "struggle",
        pp: 0,
        maxpp: 0,
        target: "",
        disabled: false,
    });

    return {
        actorSide: side,
        actorSlot: slot,
        move,
        message: "",
        afterAnimation: [],
        completed: true,
        damageResolved: true,
        nextDamageEffectiveness: 1,
        elapsed: 0,
        resolveAt: 0,
        totalDuration: 0,
        effect: {
            moveName: "",
            moveType: "normal",
            moveCategory: "physical",
            from: { x, y },
            to: { x, y },
            elapsed: 0,
            duration: 0,
            boostStat: "attack",
        },
    };
}

const MULTI_HIT_INTERVAL = 0.85;

export abstract class BattleSceneProtocolAnimations extends BattleSceneProtocolCombatantState {
    private hasActiveMove = false;
    private hasMoveEffect = false;
    private deferredRequestPhase: "choosing" | "switching" = "choosing";
    private deferredRequestMessage = "";
    private postImpactHoldTimer = 0;

    private createIdleAnimation(): QueuedMoveAnimation {
        const pos = this.getCombatantArenaPosition("player", 0);
        return createEmptyMoveAnimation("player", 0, pos.x, pos.y);
    }

    protected pendingMoveAnimation: QueuedMoveAnimation = createEmptyMoveAnimation(
        "player",
        0,
        0,
        0
    );

    protected get hasPendingMoveAnimations(): boolean {
        return (
            this.hasActiveMove ||
            this.moveAnimationQueue.length > 0 ||
            this.postImpactHoldTimer > 0
        );
    }

    protected animateSimulatorMove(
        actor: string,
        moveName: string,
        target: string,
        actorName: string
    ): QueuedMoveAnimation {
        const move = getBattleMoveForGeneration(this.ruleset.generation, {
            move: moveName,
            id: toMoveId(moveName),
            pp: 0,
            maxpp: 0,
            target: "",
            disabled: false,
        });

        const actorSide = this.getSideFromActor(actor);
        const targetSide = this.getSideFromActor(target);
        const actorSlot = this.getActorSlot(actor);
        const targetSlot = this.getActorSlot(target);

        const hasSelfBoost =
            Boolean(move.selfBoost) ||
            (Array.isArray(move.selfBoosts) && move.selfBoosts.length > 0);
        const isPureStatusMove = move.category === "status" && !hasSelfBoost;
        const resolveAt = isPureStatusMove ? 0.45 : 0.72;
        const totalDuration = resolveAt + (isPureStatusMove ? 0.65 : 1.05);

        const animation: QueuedMoveAnimation = {
            actorSide,
            actorSlot,
            move,
            message: `${actorName} usou ${moveName}!`,
            afterAnimation: [],
            completed: false,
            damageResolved: false,
            nextDamageEffectiveness: 1,
            elapsed: 0,
            resolveAt,
            totalDuration,
            effect: {
                moveName: move.name,
                moveType: move.type,
                moveCategory: move.category,
                from: this.getCombatantArenaPosition(actorSide, actorSlot),
                to: this.getCombatantArenaPosition(targetSide, targetSlot),
                elapsed: 0,
                duration: Math.min(0.55, resolveAt),
                boostStat: "attack",
            },
        };

        this.moveAnimationQueue.push(animation);

        const canCaptureRequest =
            !this.hasDeferredBattleRequest &&
            (this.phase === "choosing" ||
                this.phase === "switching" ||
                this.phase === "targeting");

        if (canCaptureRequest) {
            this.hasDeferredBattleRequest = true;
            this.deferredRequestPhase =
                this.phase === "switching" ? "switching" : "choosing";
            this.deferredRequestMessage = this.statusMessage;
        }

        this.phase = "executing";

        if (!this.hasActiveMove && this.postImpactHoldTimer <= 0) {
            this.startNextMoveAnimation();
        }

        return animation;
    }

    protected deferUntilMoveAnimationCompletes(effect: () => void): void {
        const hasPending =
            !this.pendingMoveAnimation.completed &&
            !this.pendingMoveAnimation.damageResolved;
        if (hasPending) {
            this.pendingMoveAnimation.afterAnimation.push(effect);
            return;
        }

        const currentAnim = this.activeMoveAnimation;
        if (
            this.hasActiveMove &&
            !currentAnim.completed &&
            !currentAnim.damageResolved
        ) {
            currentAnim.afterAnimation.push(effect);
            return;
        }

        effect();
    }

    protected startNextMoveAnimation(): void {
        if (this.hasActiveMove || this.postImpactHoldTimer > 0) return;
        if (this.moveAnimationQueue.length === 0) return;

        const next = this.moveAnimationQueue[0];
        this.moveAnimationQueue.splice(0, 1);

        this.currentProtocolMove = next;
        this.hasCurrentProtocolMove = true;
        this.pendingMoveAnimation = next;
        this.attackTimer[next.actorSide][next.actorSlot] = 0.35;
        this.activeMoveAnimation = next;
        this.hasActiveMove = true;
        this.hasActiveMoveAnimation = true;
        this.activeMoveEffect = next.effect;
        this.hasMoveEffect = true;
        this.statusMessage = readNonEmptyStr(next.message, "");

        playMoveAudio(next.move.id, 0.8);
        this.engine.events.emit("battle:audio", {
            kind: "move",
            moveId: next.move.id,
        });
        this.emitBattleState();
    }

    private hasAnyFaintedCombatant(): boolean {
        for (let i = 0; i < this.playerParty.length; i += 1) {
            if (readFiniteNum(this.playerParty[i].currentHp, 0) <= 0) {
                return true;
            }
        }
        for (let i = 0; i < this.enemyParty.length; i += 1) {
            if (readFiniteNum(this.enemyParty[i].currentHp, 0) <= 0) {
                return true;
            }
        }
        return false;
    }

    private hasAliveBenchPokemon(): boolean {
        const actives = this.activePlayerIndexes;
        for (let i = 0; i < this.playerParty.length; i += 1) {
            if (containsNumber(actives, i)) {
                continue;
            }
            if (readFiniteNum(this.playerParty[i].currentHp, 0) > 0) {
                return true;
            }
        }
        return false;
    }

    private isActivePlayerFainted(): boolean {
        if (readFiniteNum(this.player.currentHp, 0) <= 0) {
            return true;
        }
        const actives = this.activePlayerIndexes;
        for (let i = 0; i < actives.length; i += 1) {
            const idx = readFiniteNum(actives[i], -1);
            if (idx >= 0 && idx < this.playerParty.length) {
                if (readFiniteNum(this.playerParty[idx].currentHp, 0) <= 0) {
                    return true;
                }
            }
        }
        const chooserHp = readFiniteNum(this.choosingPokemon.currentHp, 0);
        return this.currentRequestSlot === 1 && chooserHp <= 0;
    }

    private findFirstForcedSwitchSlot(): number {
        for (let i = 0; i < this.forceSwitchSlots.length; i += 1) {
            if (Boolean(this.forceSwitchSlots[i])) {
                return i;
            }
        }
        const actives = this.activePlayerIndexes;
        for (let slot = 0; slot < actives.length; slot += 1) {
            const partyIdx = readFiniteNum(actives[slot], -1);
            if (partyIdx >= 0 && partyIdx < this.playerParty.length) {
                if (readFiniteNum(this.playerParty[partyIdx].currentHp, 0) <= 0) {
                    return slot;
                }
            }
        }
        return -1;
    }

    private restartHitAnimation(
        animation: QueuedMoveAnimation
    ): void {
        console.log("[RESTART HIT]", {
            move: animation.move.name,
            elapsed: animation.elapsed,
            nextImpactAt: animation.nextImpactAt,
            boundaries: animation.impactBoundaries,
        });

        this.attackTimer[
            animation.actorSide
        ][
            animation.actorSlot
        ] = 0.35;

        this.activeMoveEffect = {
            ...animation.effect,
            elapsed: 0,
        };

        this.hasMoveEffect = true;

        this.emitBattleState();
    }

    protected tickTimers(dt: number): void {
        this.decayCombatTimers(dt);

        if (this.postImpactHoldTimer > 0) {
            this.postImpactHoldTimer = Math.max(
                0,
                this.postImpactHoldTimer - dt
            );

            if (this.postImpactHoldTimer === 0) {
                this.advanceAnimationQueue();
            }

            return;
        }

        if (!this.hasActiveMove) return;

        const currentAnimation = this.activeMoveAnimation;

        currentAnimation.elapsed += dt;

        // Atualiza o efeito gráfico independentemente.
        if (this.hasMoveEffect) {
            const effect = this.activeMoveEffect;

            effect.elapsed = Math.min(
                effect.elapsed + dt,
                effect.duration
            );

            if (effect.elapsed >= effect.duration) {
                this.activeMoveEffect =
                    this.createIdleAnimation().effect;

                this.hasMoveEffect = false;
            }
        }

        const nextImpactAt =
            currentAnimation.nextImpactAt ??
            currentAnimation.resolveAt;

        // Reinicia a animação antes do próximo impacto.
        if (
            currentAnimation.multiHit &&
            !currentAnimation.damageResolved &&
            currentAnimation.nextImpactAt !== undefined &&
            currentAnimation.effectStartedForImpact !== nextImpactAt &&
            currentAnimation.elapsed >=
            nextImpactAt - currentAnimation.effect.duration
        ) {
            this.restartHitAnimation(currentAnimation);

            currentAnimation.effectStartedForImpact =
                nextImpactAt;
        }

        // Processa o impacto no momento correto.
        if (
            !currentAnimation.damageResolved &&
            currentAnimation.elapsed >= nextImpactAt
        ) {
            this.resolveAnimationEffects(currentAnimation);
            this.emitBattleState();
        }

        // Encerra somente quando todos os impactos terminarem.
        if (
            currentAnimation.damageResolved &&
            currentAnimation.elapsed >=
            currentAnimation.totalDuration
        ) {
            currentAnimation.completed = true;

            this.activeMoveEffect =
                this.createIdleAnimation().effect;

            this.hasMoveEffect = false;

            this.activeMoveAnimation =
                this.createIdleAnimation();

            this.hasActiveMove = false;
            this.hasActiveMoveAnimation = false;

            if (
                this.moveAnimationQueue.length === 0 &&
                this.hasAnyFaintedCombatant()
            ) {
                this.postImpactHoldTimer = FAINT_SETTLE_DELAY;
                this.emitBattleState();
                return;
            }

            this.advanceAnimationQueue();
        }
    }

    private advanceAnimationQueue(): void {
        if (this.moveAnimationQueue.length > 0) {
            this.startNextMoveAnimation();
        } else {
            this.finishAnimationQueue();
        }
    }

    private decayCombatTimers(dt: number): void {
        const sides: BattleSide[] = ["player", "enemy"];
        for (let i = 0; i < sides.length; i += 1) {
            const side = sides[i];
            this.shake[side][0] = Math.max(0, this.shake[side][0] - dt);
            this.shake[side][1] = Math.max(0, this.shake[side][1] - dt);
            this.attackTimer[side][0] = Math.max(0, this.attackTimer[side][0] - dt);
            this.attackTimer[side][1] = Math.max(0, this.attackTimer[side][1] - dt);
        }
    }

    private resolveAnimationEffects(
        animation: QueuedMoveAnimation
    ): void {
        if (animation.damageResolved) return;

        console.log("[RESOLVE IMPACT]", {
            move: animation.move.name,
            elapsed: animation.elapsed,
            multiHit: animation.multiHit,
            boundaries: [
                ...(animation.impactBoundaries ?? [])
            ],
            nextImpactAt: animation.nextImpactAt,
        });

        const boundaries =
            animation.impactBoundaries ?? [];

        if (
            animation.multiHit &&
            boundaries.length > 1
        ) {
            const effectCount = boundaries.shift()!;

            const effects =
                animation.afterAnimation.splice(
                    0,
                    effectCount
                );

            animation.impactBoundaries =
                boundaries.map(
                    boundary => boundary - effectCount
                );

            for (const effect of effects) {
                effect();
            }

            animation.nextImpactAt =
                animation.elapsed + MULTI_HIT_INTERVAL;

            animation.totalDuration = Math.max(
                animation.totalDuration,
                animation.nextImpactAt + 0.65
            );

            return;
        }

        animation.damageResolved = true;

        const effects = animation.afterAnimation.splice(
            0,
            animation.afterAnimation.length
        );

        for (const effect of effects) {
            effect();
        }
    }

    private hasRemainingForceSwitchSlot(): boolean {
        for (let i = 0; i < this.forceSwitchSlots.length; i += 1) {
            if (this.forceSwitchSlots[i]) {
                return true;
            }
        }
        return false;
    }

    private finishAnimationQueue(): void {
        if (
            this.hasActiveMove ||
            this.moveAnimationQueue.length > 0 ||
            this.postImpactHoldTimer > 0
        ) {
            return;
        }

        const syncFn = this.hasDeferredRequestSync
            ? this.deferredRequestSync
            : NOOP_DEFERRED_SYNC;
        this.deferredRequestSync = NOOP_DEFERRED_SYNC;
        this.hasDeferredRequestSync = false;
        syncFn();

        const forcedSlot = this.findFirstForcedSwitchSlot();
        const hasBench = this.hasAliveBenchPokemon();

        const hasRemainingForceSwitch =
            hasBench &&
            (forcedSlot >= 0 || this.hasRemainingForceSwitchSlot());

        const mustForceSwitchByHp =
            hasBench &&
            (forcedSlot >= 0 || this.isActivePlayerFainted());

        const hasSimRequest = this.hasSimulatorRequest;

        const simIsTeamPreview = hasSimRequest
            ? Boolean(this.simulatorRequest.teamPreview)
            : false;

        const simActiveCount =
            hasSimRequest && Array.isArray(this.simulatorRequest.active)
                ? this.simulatorRequest.active.length
                : 0;

        const chooserName = readNonEmptyStr(this.choosingPokemon.name, "Pokémon");

        if (this.phase !== "finished") {
            if (hasRemainingForceSwitch || mustForceSwitchByHp) {
                if (forcedSlot >= 0) {
                    this.currentRequestSlot = forcedSlot;
                    this.updateRequestedMoves(forcedSlot);
                }
                this.phase = "switching";
                this.statusMessage = "Escolhe um Pokémon para continuar.";
            } else if (this.hasDeferredBattleRequest) {
                const nextPhase: "choosing" | "switching" | "targeting" | "executing" =
                    this.deferredRequestPhase === "switching"
                        ? "switching"
                        : this.deferredRequestPhase;
                this.phase = nextPhase;
                if (nextPhase === "switching") {
                    this.statusMessage = "Escolhe um Pokémon para continuar.";
                } else if (nextPhase === "choosing") {
                    this.statusMessage = `O que ${chooserName} vai fazer?`;
                } else {
                    this.statusMessage = readNonEmptyStr(
                        this.deferredRequestMessage,
                        `O que ${chooserName} vai fazer?`
                    );
                }
            } else if (
                this.phase === "executing" &&
                hasSimRequest &&
                !simIsTeamPreview &&
                simActiveCount > 0
            ) {
                const slotForced =
                    this.currentRequestSlot >= 0 &&
                    this.currentRequestSlot < this.forceSwitchSlots.length &&
                    Boolean(this.forceSwitchSlots[this.currentRequestSlot]);
                const mustSwitch = hasRemainingForceSwitch || slotForced;
                this.phase = mustSwitch ? "switching" : "choosing";
                this.statusMessage = mustSwitch
                    ? "Escolhe um Pokémon para continuar."
                    : `O que ${chooserName} vai fazer?`;
            } else if (this.phase === "executing") {
                this.phase = "choosing";
                this.statusMessage = `O que ${chooserName} vai fazer?`;
            }
        }

        this.hasDeferredBattleRequest = false;
        this.deferredRequestMessage = "";
        this.emitBattleState();
    }

    private getCombatantArenaPosition(side: BattleSide, slot: 0 | 1) {
        const canvasWidth = readFiniteNum(this.engine.canvasElement.width, 0);
        const canvasHeight = readFiniteNum(this.engine.canvasElement.height, 0);
        const layout = getArenaLayout(canvasWidth, canvasHeight);
        if (slot === 0) {
            return side === "player" ? layout.playerPos : layout.enemyPos;
        }
        return side === "player"
            ? { x: canvasWidth * 0.39, y: layout.playerPos.y - 20 }
            : { x: canvasWidth * 0.62, y: layout.enemyPos.y + 42 };
    }
}