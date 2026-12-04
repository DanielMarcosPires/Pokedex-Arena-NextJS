import { BattleSceneProtocolAnimations } from "./BattleSceneProtocolAnimations";
import {
    getBattleMoveForGeneration,
    getPokemonTypesForGeneration,
} from "../../battle/pokemonShowdownSimulator";
import { playHitEffectivenessAudio } from "../../battle/BattleSoundEffects";
import type { DeferredBattleRequest, QueuedMoveAnimation } from "./types";
import { VICTORY_MUSIC } from "./types";

const EMPTY_DEFERRED_REQUEST: DeferredBattleRequest = {} as DeferredBattleRequest;

function resolveCombatantSpeciesName(species: string, fallbackName: string): string {
    const trimmed = species.trim();
    return trimmed.length > 0 ? trimmed : fallbackName;
}

function readPartAt(parts: string[], index: number): string {
    if (index < 0 || index >= parts.length) return "";
    return parts[index];
}

function parseNumericBoost(rawAmount: string): number {
    const trimmed = rawAmount.trim();
    if (trimmed.length === 0) return 0;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : 0;
}

function createEmptyProtocolAnimation(): QueuedMoveAnimation {
    const move = getBattleMoveForGeneration(9, {
        move: "Struggle",
        id: "struggle",
        pp: 0,
        maxpp: 0,
        target: "",
        disabled: false,
    });

    return {
        actorSide: "player",
        actorSlot: 0,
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
            from: { x: 0, y: 0 },
            to: { x: 0, y: 0 },
            elapsed: 0,
            duration: 0,
            boostStat: "attack",
        },
    };
}

export abstract class BattleSceneProtocol extends BattleSceneProtocolAnimations {
    private hasTrackedLatestAnim = false;
    private trackedLatestAnim: QueuedMoveAnimation = createEmptyProtocolAnimation();
    private hasTrackedCurrentMove = false;
    private trackedCurrentMove: QueuedMoveAnimation = createEmptyProtocolAnimation();
    private hasTrackedPendingMove = false;
    private trackedPendingMove: QueuedMoveAnimation = createEmptyProtocolAnimation();

    protected syncPartyTypesForGeneration(): void {
        for (let i = 0; i < this.playerParty.length; i += 1) {
            const member = this.playerParty[i];
            const lookupName = resolveCombatantSpeciesName(member.species, member.name);
            member.types = getPokemonTypesForGeneration(
                this.ruleset.generation,
                lookupName
            );
        }

        for (let i = 0; i < this.enemyParty.length; i += 1) {
            const member = this.enemyParty[i];
            const lookupName = resolveCombatantSpeciesName(member.species, member.name);
            member.types = getPokemonTypesForGeneration(
                this.ruleset.generation,
                lookupName
            );
        }
    }

    protected setBattleMessage(message: string): void {
        this.statusMessage = message;
    }

    protected handleSimulatorProtocol(chunk: string): void {
        let latestMoveAnim: QueuedMoveAnimation = this.hasTrackedPendingMove
            ? this.trackedPendingMove
            : this.hasTrackedCurrentMove
              ? this.trackedCurrentMove
              : createEmptyProtocolAnimation();
        let hasLatestMoveAnim =
            this.hasTrackedPendingMove || this.hasTrackedCurrentMove;

        const lines = chunk.split("\n");
        for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
            const line = lines[lineIndex];
            const parts = line.split("|");
            const command = readPartAt(parts, 1).trim();
            if (command.length === 0) continue;

            const actor = readPartAt(parts, 2);
            const colonIdx = actor.indexOf(":");
            const actorName =
                colonIdx >= 0 ? actor.slice(colonIdx + 1).trim() : actor.trim();

            if (command === "turn") {
                const emptyAnim = createEmptyProtocolAnimation();
                this.currentProtocolMove = emptyAnim;
                this.hasTrackedCurrentMove = false;
                this.trackedCurrentMove = emptyAnim;
                this.pendingMoveAnimation = emptyAnim;
                this.hasTrackedPendingMove = false;
                this.trackedPendingMove = emptyAnim;
                latestMoveAnim = emptyAnim;
                hasLatestMoveAnim = false;
                this.hasTrackedLatestAnim = false;
                this.trackedLatestAnim = emptyAnim;
                continue;
            }

            if (command === "switch" || command === "drag") {
                this.handleSwitchCommand(
                    actor,
                    actorName,
                    readPartAt(parts, 3),
                    readPartAt(parts, 4)
                );
                continue;
            }

            if (command === "move") {
                const moveAnim = this.animateSimulatorMove(
                    actor,
                    readPartAt(parts, 3),
                    readPartAt(parts, 4),
                    actorName
                );
                this.pendingMoveAnimation = moveAnim;
                this.trackedPendingMove = moveAnim;
                this.hasTrackedPendingMove = true;

                latestMoveAnim = moveAnim;
                hasLatestMoveAnim = true;
                this.trackedLatestAnim = moveAnim;
                this.hasTrackedLatestAnim = true;

                const shouldReplaceCurrent =
                    !this.hasTrackedCurrentMove || this.trackedCurrentMove.completed;
                if (shouldReplaceCurrent) {
                    this.currentProtocolMove = moveAnim;
                    this.trackedCurrentMove = moveAnim;
                    this.hasTrackedCurrentMove = true;
                }
                continue;
            }

            const eventTargetAnim = hasLatestMoveAnim
                ? latestMoveAnim
                : createEmptyProtocolAnimation();
            this.handleProtocolEvent(
                command,
                actor,
                actorName,
                parts,
                eventTargetAnim,
                hasLatestMoveAnim
            );
        }

        this.emitBattleState();
    }

    private resolveLatestQueuedAnimation(): {
        anim: QueuedMoveAnimation;
        found: boolean;
    } {
        if (this.moveAnimationQueue.length > 0) {
            return {
                anim: this.moveAnimationQueue[this.moveAnimationQueue.length - 1],
                found: true,
            };
        }
        if (this.hasActiveMoveAnimation && !this.activeMoveAnimation.completed) {
            return { anim: this.activeMoveAnimation, found: true };
        }
        if (this.hasTrackedPendingMove && !this.trackedPendingMove.completed) {
            return { anim: this.trackedPendingMove, found: true };
        }
        if (this.hasTrackedCurrentMove && !this.trackedCurrentMove.completed) {
            return { anim: this.trackedCurrentMove, found: true };
        }
        return { anim: createEmptyProtocolAnimation(), found: false };
    }

    private deferForAnimation(
        anim: QueuedMoveAnimation,
        hasAnim: boolean,
        effect: () => void
    ): void {
        const animIsActive =
            hasAnim && !anim.completed && !anim.damageResolved;
        if (animIsActive) {
            anim.afterAnimation.push(effect);
            return;
        }

        const currentIsActive =
            this.hasActiveMoveAnimation &&
            !this.activeMoveAnimation.completed &&
            !this.activeMoveAnimation.damageResolved;
        if (currentIsActive) {
            this.activeMoveAnimation.afterAnimation.push(effect);
            return;
        }

        effect();
    }

    private deferStateUpdate(
        anim: QueuedMoveAnimation,
        hasAnim: boolean,
        update: () => void
    ): void {
        this.deferForAnimation(anim, hasAnim, () => {
            update();
            this.emitBattleState();
        });
    }

    private handleSwitchCommand(
        actor: string,
        actorName: string,
        details: string,
        condition: string
    ): void {
        if (actor.startsWith("p1")) {
            const slot = this.getActorSlot(actor);
            if (slot >= 0 && slot < this.forceSwitchSlots.length) {
                this.forceSwitchSlots[slot] = false;
            }
        }

        const applySwitch = () => {
            this.updateActivePokemon(actor, details, condition);
            this.setBattleMessage(`Vai, ${actorName}!`);
            let anyForcedRemaining = false;
            for (let i = 0; i < this.forceSwitchSlots.length; i += 1) {
                if (this.forceSwitchSlots[i]) {
                    anyForcedRemaining = true;
                    break;
                }
            }
            if (
                actor.startsWith("p1") &&
                this.deferredBattleRequest.phase === "switching" &&
                !anyForcedRemaining
            ) {
                this.deferredBattleRequest = EMPTY_DEFERRED_REQUEST;
            }
            this.emitBattleState();
        };

        const latest = this.resolveLatestQueuedAnimation();
        if (this.hasPendingMoveAnimations && latest.found && !latest.anim.completed) {
            latest.anim.afterAnimation.push(applySwitch);
            return;
        }

        applySwitch();
    }

    private resolveEventTargetAnim(
        eventAnim: QueuedMoveAnimation,
        hasEventAnim: boolean
    ): { anim: QueuedMoveAnimation; found: boolean } {
        if (hasEventAnim) {
            return { anim: eventAnim, found: true };
        }
        if (this.hasTrackedPendingMove) {
            return { anim: this.trackedPendingMove, found: true };
        }
        if (this.hasTrackedCurrentMove) {
            return { anim: this.trackedCurrentMove, found: true };
        }
        if (this.hasTrackedLatestAnim) {
            return { anim: this.trackedLatestAnim, found: true };
        }
        return { anim: createEmptyProtocolAnimation(), found: false };
    }

    private handleProtocolEvent(
        command: string,
        actor: string,
        actorName: string,
        parts: string[],
        eventAnim: QueuedMoveAnimation,
        hasEventAnim: boolean
    ): void {
        const resolvedTarget = this.resolveEventTargetAnim(eventAnim, hasEventAnim);
        const targetAnim = resolvedTarget.anim;
        const hasTargetAnim = resolvedTarget.found;

        switch (command) {
            case "-damage":
            case "-heal": {
                const effectiveness = hasTargetAnim
                    ? targetAnim.nextDamageEffectiveness
                    : 1;
                if (hasTargetAnim) {
                    targetAnim.nextDamageEffectiveness = 1;
                }

                this.deferStateUpdate(targetAnim, hasTargetAnim, () => {
                    this.updatePokemonCondition(actor, readPartAt(parts, 3));
                    if (command === "-heal") {
                        this.setBattleMessage(`${actorName} recuperou HP.`);
                        return;
                    }
                    const side = this.getSideFromActor(actor);
                    const slot = this.getActorSlot(actor);
                    this.shake[side][slot] = 0.42;
                    this.setBattleMessage(`${actorName} sofreu dano!`);
                    playHitEffectivenessAudio(effectiveness, 0.8);
                    this.engine.events.emit("battle:audio", {
                        kind: "hit",
                        effectiveness,
                    });
                });
                break;
            }
            case "faint":
                this.deferStateUpdate(targetAnim, hasTargetAnim, () => {
                    this.updatePokemonCondition(actor, "0 fnt");
                    this.setBattleMessage(`${actorName} desmaiou!`);
                });
                break;
            case "-status":
                this.deferStateUpdate(targetAnim, hasTargetAnim, () => {
                    this.setPokemonStatus(actor, readPartAt(parts, 3));
                    this.setBattleMessage(
                        `${actorName} recebeu uma condição de estado.`
                    );
                });
                break;
            case "-curestatus":
                this.deferStateUpdate(targetAnim, hasTargetAnim, () => {
                    this.setPokemonStatus(actor, "");
                    this.setBattleMessage(
                        `${actorName} não está mais com condição de estado.`
                    );
                });
                break;
            case "-boost":
            case "-unboost":
                this.deferStateUpdate(targetAnim, hasTargetAnim, () => {
                    this.applySimulatorBoost(
                        actor,
                        readPartAt(parts, 3),
                        parseNumericBoost(readPartAt(parts, 4)),
                        command === "-unboost"
                    );
                    this.setBattleMessage(
                        `${actorName} teve seus atributos alterados.`
                    );
                });
                break;
            case "-supereffective":
                this.setEffectivenessModifier(
                    2,
                    "É super efetivo!",
                    targetAnim,
                    hasTargetAnim
                );
                break;
            case "-resisted":
                this.setEffectivenessModifier(
                    0.5,
                    "Não é muito efetivo...",
                    targetAnim,
                    hasTargetAnim
                );
                break;
            case "-immune":
                this.deferStateUpdate(targetAnim, hasTargetAnim, () => {
                    this.setBattleMessage("Não teve efeito!");
                });
                break;
            case "-crit":
                this.deferStateUpdate(targetAnim, hasTargetAnim, () => {
                    this.setBattleMessage("Golpe crítico!");
                });
                break;
            case "win":
                this.deferStateUpdate(targetAnim, hasTargetAnim, () => {
                    this.phase = "finished";
                    const rawWinner = readPartAt(parts, 2).trim().toLowerCase();
                    const playerLower = this.playerLabel.trim().toLowerCase();
                    this.winnerSide =
                        rawWinner === playerLower ? "player" : "enemy";
                    this.deferredBattleRequest = EMPTY_DEFERRED_REQUEST;
                    this.victoryElapsed = 0;
                    this.music.playLoop(VICTORY_MUSIC.src, {
                        volume: VICTORY_MUSIC.volume,
                        loopStart: VICTORY_MUSIC.loopStart,
                        loopEnd: VICTORY_MUSIC.loopEnd,
                    });
                });
                break;
            case "tie":
                this.deferStateUpdate(targetAnim, hasTargetAnim, () => {
                    this.phase = "finished";
                    this.winnerSide = "none";
                    this.deferredBattleRequest = EMPTY_DEFERRED_REQUEST;
                    this.setBattleMessage("A batalha terminou empatada.");
                });
                break;
        }
    }

    private setEffectivenessModifier(
        multiplier: number,
        message: string,
        targetAnim: QueuedMoveAnimation,
        hasTargetAnim: boolean
    ): void {
        if (hasTargetAnim && !targetAnim.completed) {
            targetAnim.nextDamageEffectiveness = multiplier;
        }
        this.deferStateUpdate(targetAnim, hasTargetAnim, () => {
            this.setBattleMessage(message);
        });
    }
}