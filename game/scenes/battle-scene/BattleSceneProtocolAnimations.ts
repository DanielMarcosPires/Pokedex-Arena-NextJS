import { BattleSceneProtocolCombatantState } from "./BattleSceneProtocolCombatantState";
import {
    getBattleMoveForGeneration,
    toMoveId,
} from "../../battle/pokemonShowdownSimulator";
import { getArenaLayout, type BattleSide } from "../../battle/BattleRenderer";
import { playMoveAudio } from "../../battle/BattleSoundEffects";
import type { QueuedMoveAnimation } from "./types";

const FAINT_SETTLE_DELAY = 0.55;
const NOOP_DEFERRED_SYNC: () => void = () => {};

function readFiniteNum(value: unknown, fallback: number): number {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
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

export abstract class BattleSceneProtocolAnimations extends BattleSceneProtocolCombatantState {
    private hasActiveMove = false;
    private hasMoveEffect = false;
    private deferredRequestPhase: "choosing" | "switching" = "choosing";
    private deferredRequestMessage = "";
    private pendingSyncCallback: () => void = NOOP_DEFERRED_SYNC;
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
        this.pendingMoveAnimation = next;
        this.attackTimer[next.actorSide][next.actorSlot] = 0.35;
        this.activeMoveAnimation = next;
        this.hasActiveMove = true;
        this.activeMoveEffect = next.effect;
        this.hasMoveEffect = true;
        this.statusMessage = next.message;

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

    protected tickTimers(dt: number): void {
        this.decayCombatTimers(dt);

        if (this.postImpactHoldTimer > 0) {
            this.postImpactHoldTimer = Math.max(0, this.postImpactHoldTimer - dt);
            if (this.postImpactHoldTimer === 0) {
                this.advanceAnimationQueue();
            }
            return;
        }

        const currentAnimation = this.activeMoveAnimation;
        if (!this.hasActiveMove) return;

        currentAnimation.elapsed += dt;

        if (this.hasMoveEffect) {
            this.activeMoveEffect.elapsed = Math.min(
                currentAnimation.elapsed,
                this.activeMoveEffect.duration
            );
            if (currentAnimation.elapsed >= this.activeMoveEffect.duration) {
                this.activeMoveEffect = this.createIdleAnimation().effect;
                this.hasMoveEffect = false;
            }
        }

        if (
            !currentAnimation.damageResolved &&
            currentAnimation.elapsed >= currentAnimation.resolveAt
        ) {
            this.resolveAnimationEffects(currentAnimation);
            this.emitBattleState();
        }

        if (currentAnimation.elapsed >= currentAnimation.totalDuration) {
            if (!currentAnimation.damageResolved) {
                this.resolveAnimationEffects(currentAnimation);
            }

            currentAnimation.completed = true;
            this.activeMoveEffect = this.createIdleAnimation().effect;
            this.hasMoveEffect = false;
            this.activeMoveAnimation = this.createIdleAnimation();
            this.hasActiveMove = false;

            if (this.hasAnyFaintedCombatant()) {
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

    private resolveAnimationEffects(animation: QueuedMoveAnimation): void {
        if (animation.damageResolved) return;
        animation.damageResolved = true;
        const queuedEffects = animation.afterAnimation.splice(
            0,
            animation.afterAnimation.length
        );
        for (let i = 0; i < queuedEffects.length; i += 1) {
            queuedEffects[i]();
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
        const syncFn = this.pendingSyncCallback;
        this.pendingSyncCallback = NOOP_DEFERRED_SYNC;
        syncFn();

        const hasRemainingForceSwitch = this.hasRemainingForceSwitchSlot();
        const hasSimRequest = this.hasSimulatorRequest;
        const simIsTeamPreview =
            hasSimRequest ? Boolean(this.simulatorRequest.teamPreview) : false;
        const simActiveCount =
            hasSimRequest && Array.isArray(this.simulatorRequest.active)
                ? this.simulatorRequest.active.length
                : 0;

        if (this.hasDeferredBattleRequest && this.phase !== "finished") {
            let nextPhase: "choosing" | "switching" | "targeting" | "executing" =
                this.deferredRequestPhase;
            if (hasRemainingForceSwitch) {
                nextPhase = "switching";
            } else if (this.deferredRequestPhase === "switching") {
                nextPhase = "choosing";
            }

            this.phase = nextPhase;
            if (nextPhase === "switching") {
                this.statusMessage = "Escolhe um Pokémon para continuar.";
            } else if (nextPhase === "choosing") {
                this.statusMessage = `O que ${this.choosingPokemon.name} vai fazer?`;
            } else {
                this.statusMessage = this.deferredRequestMessage;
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
                this.forceSwitchSlots[this.currentRequestSlot];
            const mustSwitch = hasRemainingForceSwitch || slotForced;
            this.phase = mustSwitch ? "switching" : "choosing";
            this.statusMessage = mustSwitch
                ? "Escolhe um Pokémon para continuar."
                : `O que ${this.choosingPokemon.name} vai fazer?`;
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