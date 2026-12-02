import { BattleSceneProtocolCombatantState } from "./BattleSceneProtocolCombatantState";
import { getBattleMoveForGeneration, toMoveId } from "../../battle/pokemonShowdownSimulator";
import { getArenaLayout, type BattleSide } from "../../battle/BattleRenderer";
import { playMoveAudio } from "../../battle/BattleSoundEffects";
import type { QueuedMoveAnimation } from "./types";

const FAINT_SETTLE_DELAY = 0.55;

export abstract class BattleSceneProtocolAnimations extends BattleSceneProtocolCombatantState {
    protected pendingMoveAnimation: QueuedMoveAnimation | null = null;
    private postImpactHoldTimer = 0;

    protected get hasPendingMoveAnimations(): boolean {
        return (
            this.activeMoveAnimation !== null ||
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
        });

        const actorSide = this.getSideFromActor(actor);
        const targetSide = this.getSideFromActor(target);
        const actorSlot = this.getActorSlot(actor);
        const targetSlot = this.getActorSlot(target);

        const isPureStatusMove =
            move.category === "status" &&
            !move.selfBoost &&
            !move.selfBoosts?.length;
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
            },
        };

        this.moveAnimationQueue.push(animation);

        if (
            !this.deferredBattleRequest &&
            (this.phase === "choosing" ||
                this.phase === "switching" ||
                this.phase === "targeting")
        ) {
            this.deferredBattleRequest = {
                phase: this.phase === "switching" ? "switching" : "choosing",
                message: this.statusMessage,
            };
        }

        this.phase = "executing";

        if (!this.activeMoveAnimation && this.postImpactHoldTimer <= 0) {
            this.startNextMoveAnimation();
        }

        return animation;
    }

    protected deferUntilMoveAnimationCompletes(effect: () => void): void {
        const targetAnim = this.pendingMoveAnimation ?? this.currentProtocolMove;
        if (targetAnim && !targetAnim.completed && !targetAnim.damageResolved) {
            targetAnim.afterAnimation.push(effect);
            return;
        }
        effect();
    }

    protected startNextMoveAnimation(): void {
        if (this.activeMoveAnimation || this.postImpactHoldTimer > 0) return;
        const next = this.moveAnimationQueue.shift();
        if (!next) return;

        this.currentProtocolMove = next;
        this.attackTimer[next.actorSide][next.actorSlot] = 0.35;
        this.activeMoveAnimation = next;
        this.activeMoveEffect = next.effect;
        this.statusMessage = next.message;

        playMoveAudio(next.move, 0.8);
        this.engine.events.emit("battle:audio", {
            kind: "move",
            moveId: next.move.id,
        });
        this.emitBattleState();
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

        const animation = this.activeMoveAnimation;
        if (!animation) return;

        animation.elapsed += dt;

        if (this.activeMoveEffect) {
            this.activeMoveEffect.elapsed = Math.min(
                animation.elapsed,
                this.activeMoveEffect.duration
            );
            if (animation.elapsed >= this.activeMoveEffect.duration) {
                this.activeMoveEffect = null;
            }
        }

        if (!animation.damageResolved && animation.elapsed >= animation.resolveAt) {
            this.resolveAnimationEffects(animation);
            this.emitBattleState();
        }

        if (animation.elapsed >= animation.totalDuration) {
            if (!animation.damageResolved) {
                this.resolveAnimationEffects(animation);
            }

            animation.completed = true;
            this.activeMoveEffect = null;
            this.activeMoveAnimation = null;

            const hasFaintedCombatant =
                this.playerParty.some((p) => p.currentHp <= 0) ||
                this.enemyParty.some((p) => p.currentHp <= 0);

            if (hasFaintedCombatant) {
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
        for (const side of ["player", "enemy"] as const) {
            this.shake[side][0] = Math.max(0, this.shake[side][0] - dt);
            this.shake[side][1] = Math.max(0, this.shake[side][1] - dt);
            this.attackTimer[side][0] = Math.max(0, this.attackTimer[side][0] - dt);
            this.attackTimer[side][1] = Math.max(0, this.attackTimer[side][1] - dt);
        }
    }

    private resolveAnimationEffects(animation: QueuedMoveAnimation): void {
        if (animation.damageResolved) return;
        animation.damageResolved = true;
        animation.afterAnimation.splice(0).forEach((effect) => effect());
    }

    private finishAnimationQueue(): void {
        const syncFn = this.deferredRequestSync;
        this.deferredRequestSync = null;
        syncFn?.();

        const hasRemainingForceSwitch = this.forceSwitchSlots.some(Boolean);

        if (this.deferredBattleRequest && this.phase !== "finished") {
            const nextPhase = hasRemainingForceSwitch
                ? "switching"
                : this.deferredBattleRequest.phase === "switching"
                  ? "choosing"
                  : this.deferredBattleRequest.phase;
            this.phase = nextPhase;
            this.statusMessage =
                nextPhase === "switching"
                    ? "Escolhe um Pokémon para continuar."
                    : nextPhase === "choosing"
                      ? `O que ${this.choosingPokemon.name} vai fazer?`
                      : this.deferredBattleRequest.message;
        } else if (
            this.phase === "executing" &&
            this.simulatorRequest &&
            !this.simulatorRequest.teamPreview &&
            this.simulatorRequest.active?.length
        ) {
            const mustSwitch =
                hasRemainingForceSwitch ||
                Boolean(this.forceSwitchSlots[this.currentRequestSlot]);
            this.phase = mustSwitch ? "switching" : "choosing";
            this.statusMessage = mustSwitch
                ? "Escolhe um Pokémon para continuar."
                : `O que ${this.choosingPokemon.name} vai fazer?`;
        }

        this.deferredBattleRequest = null;
        this.emitBattleState();
    }

    private getCombatantArenaPosition(side: BattleSide, slot: 0 | 1) {
        const layout = getArenaLayout(
            this.engine.canvasElement.width,
            this.engine.canvasElement.height
        );
        if (slot === 0) {
            return side === "player" ? layout.playerPos : layout.enemyPos;
        }
        return side === "player"
            ? { x: this.engine.canvasElement.width * 0.39, y: layout.playerPos.y - 20 }
            : { x: this.engine.canvasElement.width * 0.62, y: layout.enemyPos.y + 42 };
    }
}