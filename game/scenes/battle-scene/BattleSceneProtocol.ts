import { BattleSceneProtocolAnimations } from "./BattleSceneProtocolAnimations";
import { getPokemonTypesForGeneration } from "../../battle/pokemonShowdownSimulator";
import { playHitEffectivenessAudio } from "../../battle/BattleSoundEffects";
import type { QueuedMoveAnimation } from "./types";
import { VICTORY_MUSIC } from "./types";

export abstract class BattleSceneProtocol extends BattleSceneProtocolAnimations {
    protected syncPartyTypesForGeneration(): void {
        for (const member of [...this.playerParty, ...this.enemyParty]) {
            member.types = getPokemonTypesForGeneration(
                this.ruleset.generation,
                member.species ?? member.name
            );
        }
    }

    protected setBattleMessage(message: string): void {
        this.statusMessage = message;
    }

    protected handleSimulatorProtocol(chunk: string): void {
        let latestMoveAnim: QueuedMoveAnimation | null =
            this.pendingMoveAnimation ?? this.currentProtocolMove;

        for (const line of chunk.split("\n")) {
            const parts = line.split("|");
            const command = parts[1];
            if (!command) continue;

            const actor = parts[2] ?? "";
            const actorName = actor.includes(":")
                ? actor.slice(actor.indexOf(":") + 1).trim()
                : actor;

            if (command === "turn") {
                this.currentProtocolMove = null;
                this.pendingMoveAnimation = null;
                latestMoveAnim = null;
                continue;
            }

            if (command === "switch" || command === "drag") {
                this.handleSwitchCommand(actor, actorName, parts[3], parts[4]);
                continue;
            }

            if (command === "move") {
                const moveAnim = this.animateSimulatorMove(
                    actor,
                    parts[3] ?? "",
                    parts[4] ?? "",
                    actorName
                );
                this.pendingMoveAnimation = moveAnim;
                latestMoveAnim = moveAnim;
                if (!this.currentProtocolMove || this.currentProtocolMove.completed) {
                    this.currentProtocolMove = moveAnim;
                }
                continue;
            }

            this.handleProtocolEvent(command, actor, actorName, parts, latestMoveAnim);
        }

        this.emitBattleState();
    }

    private getLatestQueuedAnimation(): QueuedMoveAnimation | null {
        return (
            this.moveAnimationQueue[this.moveAnimationQueue.length - 1] ??
            this.activeMoveAnimation ??
            this.pendingMoveAnimation ??
            this.currentProtocolMove
        );
    }

    private deferForAnimation(
        anim: QueuedMoveAnimation | null,
        effect: () => void
    ): void {
        const activeAnim =
            anim && !anim.completed && !anim.damageResolved
                ? anim
                : this.activeMoveAnimation &&
                    !this.activeMoveAnimation.completed &&
                    !this.activeMoveAnimation.damageResolved
                  ? this.activeMoveAnimation
                  : null;

        if (activeAnim) {
            activeAnim.afterAnimation.push(effect);
            return;
        }

        effect();
    }

    private deferStateUpdate(
        anim: QueuedMoveAnimation | null,
        update: () => void
    ): void {
        this.deferForAnimation(anim, () => {
            update();
            this.emitBattleState();
        });
    }

    private handleSwitchCommand(
        actor: string,
        actorName: string,
        details?: string,
        condition?: string
    ): void {
        if (actor.startsWith("p1")) {
            const slot = this.getActorSlot(actor);
            this.forceSwitchSlots[slot] = false;
        }

        const applySwitch = () => {
            this.updateActivePokemon(actor, details, condition);
            this.setBattleMessage(`Vai, ${actorName}!`);
            if (
                actor.startsWith("p1") &&
                this.deferredBattleRequest?.phase === "switching" &&
                !this.forceSwitchSlots.some(Boolean)
            ) {
                this.deferredBattleRequest = null;
            }
            this.emitBattleState();
        };

        const queueTarget = this.hasPendingMoveAnimations
            ? this.getLatestQueuedAnimation()
            : null;

        if (queueTarget && !queueTarget.completed) {
            queueTarget.afterAnimation.push(applySwitch);
            return;
        }

        applySwitch();
    }

    private handleProtocolEvent(
        command: string,
        actor: string,
        actorName: string,
        parts: string[],
        eventAnim: QueuedMoveAnimation | null
    ): void {
        const targetAnim =
            eventAnim ?? this.pendingMoveAnimation ?? this.currentProtocolMove;

        switch (command) {
            case "-damage":
            case "-heal": {
                const effectiveness = targetAnim?.nextDamageEffectiveness ?? 1;
                if (targetAnim) targetAnim.nextDamageEffectiveness = 1;

                this.deferStateUpdate(targetAnim, () => {
                    this.updatePokemonCondition(actor, parts[3] ?? "");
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
                this.deferStateUpdate(targetAnim, () => {
                    this.updatePokemonCondition(actor, "0 fnt");
                    this.setBattleMessage(`${actorName} desmaiou!`);
                });
                break;
            case "-status":
                this.deferStateUpdate(targetAnim, () => {
                    this.setPokemonStatus(actor, parts[3] ?? "");
                    this.setBattleMessage(`${actorName} recebeu uma condição de estado.`);
                });
                break;
            case "-curestatus":
                this.deferStateUpdate(targetAnim, () => {
                    this.setPokemonStatus(actor, "");
                    this.setBattleMessage(`${actorName} não está mais com condição de estado.`);
                });
                break;
            case "-boost":
            case "-unboost":
                this.deferStateUpdate(targetAnim, () => {
                    this.applySimulatorBoost(
                        actor,
                        parts[3] ?? "",
                        Number(parts[4]),
                        command === "-unboost"
                    );
                    this.setBattleMessage(`${actorName} teve seus atributos alterados.`);
                });
                break;
            case "-supereffective":
                this.setEffectivenessModifier(2, "É super efetivo!", targetAnim);
                break;
            case "-resisted":
                this.setEffectivenessModifier(0.5, "Não é muito efetivo...", targetAnim);
                break;
            case "-immune":
                this.deferStateUpdate(targetAnim, () => {
                    this.setBattleMessage("Não teve efeito!");
                });
                break;
            case "-crit":
                this.deferStateUpdate(targetAnim, () => {
                    this.setBattleMessage("Golpe crítico!");
                });
                break;
            case "win":
                this.deferStateUpdate(targetAnim, () => {
                    this.phase = "finished";
                    this.winnerSide =
                        parts[2]?.toLowerCase() === this.playerLabel.toLowerCase()
                            ? "player"
                            : "enemy";
                    this.deferredBattleRequest = null;
                    this.victoryElapsed = 0;
                    this.music.playLoop(VICTORY_MUSIC.src, {
                        volume: VICTORY_MUSIC.volume,
                        loopStart: VICTORY_MUSIC.loopStart,
                        loopEnd: VICTORY_MUSIC.loopEnd,
                    });
                });
                break;
            case "tie":
                this.deferStateUpdate(targetAnim, () => {
                    this.phase = "finished";
                    this.winnerSide = null;
                    this.deferredBattleRequest = null;
                    this.setBattleMessage("A batalha terminou empatada.");
                });
                break;
        }
    }

    private setEffectivenessModifier(
        multiplier: number,
        message: string,
        targetAnim: QueuedMoveAnimation | null
    ): void {
        if (targetAnim && !targetAnim.completed) {
            targetAnim.nextDamageEffectiveness = multiplier;
        }
        this.deferStateUpdate(targetAnim, () => {
            this.setBattleMessage(message);
        });
    }
}