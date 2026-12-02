import { BattleSceneCore } from "./BattleSceneCore";
import { createInitialStatStages, type BattleCombatant } from "../../battle/BattleStats";
import { getBattleMoveForGeneration, getPokemonTypesForGeneration, toMoveId } from "../../battle/pokemonShowdownSimulator";
import { getArenaLayout, type BattleSide } from "../../battle/BattleRenderer";
import { playHitEffectivenessAudio, playMoveAudio } from "../../battle/BattleSoundEffects";
import { VICTORY_MUSIC, type QueuedMoveAnimation } from "./types";

export abstract class BattleSceneProtocol extends BattleSceneCore {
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
        for (const line of chunk.split("\n")) {
            const parts = line.split("|");
            const command = parts[1];
            const actor = parts[2] ?? "";
            const actorName = actor.includes(":")
                ? actor.slice(actor.indexOf(":") + 1).trim()
                : actor;

            if (command === "turn") {
                this.currentProtocolMove = null;
                continue;
            }

            if (command === "switch" || command === "drag") {
                this.updateActivePokemon(actor, parts[3], parts[4]);
                this.deferUntilMoveAnimationCompletes(() => {
                    this.setBattleMessage(`Vai, ${actorName}!`);
                    if (
                        actor.startsWith("p1") &&
                        this.deferredBattleRequest?.phase === "switching" &&
                        !this.forceSwitchSlots.some(Boolean)
                    ) {
                        this.deferredBattleRequest = null;
                    }
                });
            } else if (command === "move") {
                this.currentProtocolMove = this.animateSimulatorMove(
                    actor,
                    parts[3],
                    parts[4],
                    actorName
                );
            } else if (command === "-damage" || command === "-heal") {
                const currentMove = this.currentProtocolMove;
                const effectiveness = currentMove?.nextDamageEffectiveness ?? 1;
                if (currentMove) currentMove.nextDamageEffectiveness = 1;
                this.deferUntilMoveAnimationCompletes(() => {
                    this.updatePokemonCondition(actor, parts[3]);
                    this.setBattleMessage(
                        command === "-heal"
                            ? `${actorName} recuperou HP.`
                            : `${actorName} sofreu dano.`
                    );
                    if (command === "-damage") {
                        const side: BattleSide = actor.startsWith("p1")
                            ? "player"
                            : "enemy";
                        const slot: 0 | 1 = /^[p][12]b/.test(actor) ? 1 : 0;
                        this.shake[side][slot] = 0.3;
                        playHitEffectivenessAudio(effectiveness, 0.8);
                        this.engine.events.emit("battle:audio", {
                            kind: "hit",
                            effectiveness,
                        });
                    }
                });
            } else if (command === "faint") {
                this.deferUntilMoveAnimationCompletes(() => {
                    this.updatePokemonCondition(actor, "0 fnt");
                    this.setBattleMessage(`${actorName} desmaiou!`);
                });
            } else if (command === "-status") {
                this.deferUntilMoveAnimationCompletes(() => {
                    this.setPokemonStatus(actor, parts[3]);
                    this.setBattleMessage(`${actorName} recebeu uma condição de estado.`);
                });
            } else if (command === "-curestatus") {
                this.deferUntilMoveAnimationCompletes(() => {
                    this.setPokemonStatus(actor, "");
                    this.setBattleMessage(`${actorName} não está mais com condição de estado.`);
                });
            } else if (command === "-boost" || command === "-unboost") {
                this.deferUntilMoveAnimationCompletes(() => {
                    this.applySimulatorBoost(
                        actor,
                        parts[3],
                        Number(parts[4]),
                        command === "-unboost"
                    );
                    this.setBattleMessage(`${actorName} teve seus atributos alterados.`);
                });
            } else if (command === "-supereffective") {
                if (this.currentProtocolMove && !this.currentProtocolMove.completed) {
                    this.currentProtocolMove.nextDamageEffectiveness = 2;
                }
                this.deferUntilMoveAnimationCompletes(() => {
                    this.setBattleMessage("É super efetivo!");
                });
            } else if (command === "-resisted") {
                if (this.currentProtocolMove && !this.currentProtocolMove.completed) {
                    this.currentProtocolMove.nextDamageEffectiveness = 0.5;
                }
                this.deferUntilMoveAnimationCompletes(() => {
                    this.setBattleMessage("Não é muito efetivo...");
                });
            } else if (command === "-immune") {
                this.deferUntilMoveAnimationCompletes(() => {
                    this.setBattleMessage("Não teve efeito!");
                });
            } else if (command === "-crit") {
                this.deferUntilMoveAnimationCompletes(() => {
                    this.setBattleMessage("Golpe crítico!");
                });
            } else if (command === "win") {
                this.deferUntilMoveAnimationCompletes(() => {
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
            } else if (command === "tie") {
                this.deferUntilMoveAnimationCompletes(() => {
                    this.phase = "finished";
                    this.winnerSide = null;
                    this.deferredBattleRequest = null;
                    this.setBattleMessage("A batalha terminou empatada.");
                });
            }
        }

        this.emitBattleState();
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
        const actorSide: BattleSide = actor.startsWith("p1") ? "player" : "enemy";
        const targetSide: BattleSide = target.startsWith("p1") ? "player" : "enemy";
        const actorSlot: 0 | 1 = /^[p][12]b/.test(actor) ? 1 : 0;
        const targetSlot = /^[p][12]b/.test(target) ? 1 : 0;
        const layout = getArenaLayout(
            this.engine.canvasElement.width,
            this.engine.canvasElement.height
        );
        const isPureStatusMove =
            move.category === "status" && !move.selfBoost && !move.selfBoosts?.length;
        const resolveAt = isPureStatusMove ? 0.45 : 0.75;
        const totalDuration = resolveAt + (isPureStatusMove ? 0.65 : 1.05);
        const getPosition = (side: BattleSide, slot: number) => {
            if (slot === 0) return side === "player" ? layout.playerPos : layout.enemyPos;
            return side === "player"
                ? { x: this.engine.canvasElement.width * 0.39, y: layout.playerPos.y - 20 }
                : { x: this.engine.canvasElement.width * 0.62, y: layout.enemyPos.y + 42 };
        };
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
                from: getPosition(actorSide, actorSlot),
                to: getPosition(targetSide, targetSlot),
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

        if (!this.activeMoveAnimation) this.startNextMoveAnimation();
        return animation;
    }

    protected deferUntilMoveAnimationCompletes(effect: () => void): void {
        const currentMove = this.currentProtocolMove;
        if (currentMove && !currentMove.completed && !currentMove.damageResolved) {
            currentMove.afterAnimation.push(effect);
            return;
        }
        effect();
    }

    protected startNextMoveAnimation(): void {
        if (this.activeMoveAnimation) return;
        const next = this.moveAnimationQueue.shift();
        if (!next) return;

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

    protected updateActivePokemon(actor: string, details?: string, condition?: string): void {
        const side: BattleSide = actor.startsWith("p1") ? "player" : "enemy";
        const slot = /^[p][12]b/.test(actor) ? 1 : 0;
        const party = side === "player" ? this.playerParty : this.enemyParty;
        const index = this.findPartyIndex(actor, details, party, { preferBench: true });
        if (index < 0) return;

        if (side === "player") {
            if (slot === 1) this.activePlayerSecondIndex = index;
            else this.activePlayerIndex = index;

            this.pendingChoices = this.pendingChoices.map((choice, choiceSlot) => {
                const match = /^switch (\d+)$/.exec(choice ?? "");
                const switchedPartyIndex = match ? Number(match[1]) - 1 : -1;
                if (choiceSlot === slot || switchedPartyIndex === index) {
                    return null;
                }
                return choice;
            });

            this.updateRequestedMoves(slot);
        } else if (slot === 1) {
            this.activeEnemySecondIndex = index;
        } else {
            this.activeEnemyIndex = index;
        }

        const member = party[index];
        if (condition) this.updateCondition(member, condition);
    }

    protected applySubmittedSwitches(): void {
        if (this.pendingPlayerSwitches.length === 0) return;
        this.pendingPlayerSwitches.forEach(({ slot, partyIndex }) => {
            if (slot === 1) this.activePlayerSecondIndex = partyIndex;
            else this.activePlayerIndex = partyIndex;
        });
        this.pendingChoices = [];
    }

    protected updatePokemonCondition(actor: string, condition: string): void {
        const side: BattleSide = actor.startsWith("p1") ? "player" : "enemy";
        const party = side === "player" ? this.playerParty : this.enemyParty;
        const index = this.findPartyIndex(actor, undefined, party, { preferBench: false });
        if (index >= 0) this.updateCondition(party[index], condition);
    }

    protected updateCondition(member: BattleCombatant, condition: string): void {
        const hpMatch = condition.match(/(\d+)\/(\d+)/);
        if (hpMatch) {
            member.currentHp = Number(hpMatch[1]);
            member.maxHp = Number(hpMatch[2]);
        } else if (condition.includes("fnt") || condition.startsWith("0")) {
            member.currentHp = 0;
        }

        const statusCode = condition.trim().split(/\s+/)[1] ?? "";
        this.setMemberStatus(member, statusCode);
    }

    protected setPokemonStatus(actor: string, statusCode: string): void {
        const side: BattleSide = actor.startsWith("p1") ? "player" : "enemy";
        const party = side === "player" ? this.playerParty : this.enemyParty;
        const index = this.findPartyIndex(actor, undefined, party, { preferBench: false });
        if (index >= 0) this.setMemberStatus(party[index], statusCode);
    }

    protected setMemberStatus(member: BattleCombatant, statusCode: string): void {
        const statuses: Record<string, NonNullable<BattleCombatant["status"]> | null> = {
            psn: "poison",
            tox: "bad-poison",
            slp: "sleep",
            brn: "burn",
            par: "paralysis",
            frz: "freeze",
        };
        member.status = statuses[statusCode] ?? null;
    }

    protected applySimulatorBoost(
        actor: string,
        statCode: string,
        amount: number,
        reverse: boolean
    ): void {
        const side: BattleSide = actor.startsWith("p1") ? "player" : "enemy";
        const party = side === "player" ? this.playerParty : this.enemyParty;
        const index = this.findPartyIndex(actor, undefined, party, { preferBench: false });
        if (index < 0) return;

        const statMap: Record<string, keyof NonNullable<BattleCombatant["statStages"]>> = {
            atk: "attack",
            def: "defense",
            spa: "specialAttack",
            spd: "specialDefense",
            spe: "speed",
        };
        const stat = statMap[statCode];
        if (!stat) return;

        const direction = reverse ? -1 : 1;
        const current = party[index].statStages?.[stat] ?? 0;
        party[index].statStages = {
            ...createInitialStatStages(),
            ...party[index].statStages,
            [stat]: Math.max(-6, Math.min(6, current + amount * direction)),
        };
    }

    protected findPartyIndex(
        actor: string,
        details: string | undefined,
        party: BattleCombatant[],
        options: { preferBench: boolean } = { preferBench: false }
    ): number {
        const nickname = actor.includes(":")
            ? actor.slice(actor.indexOf(":") + 1).trim()
            : actor.trim();
        const species = details?.split(",")[0]?.trim() ?? "";
        const nicknameId = toMoveId(nickname);
        const speciesId = toMoveId(species);
        const matchingIndexes = party.flatMap((member, index) =>
            toMoveId(member.name) === nicknameId ||
            (speciesId !== "" && toMoveId(member.species ?? member.name) === speciesId)
                ? [index]
                : []
        );
        if (matchingIndexes.length <= 1) return matchingIndexes[0] ?? -1;

        const isPlayerSide = party === this.playerParty;
        const slot = /^[p][12]b/.test(actor) ? 1 : 0;
        const slotActiveIndex = isPlayerSide
            ? slot === 1
                ? this.activePlayerSecondIndex
                : this.activePlayerIndex
            : slot === 1
                ? this.activeEnemySecondIndex
                : this.activeEnemyIndex;
        const activeIndexes = new Set(
            isPlayerSide ? this.activePlayerIndexes : this.activeEnemyIndexes
        );

        if (options.preferBench) {
            const benchAlive = matchingIndexes.find(
                (idx) => !activeIndexes.has(idx) && (party[idx]?.currentHp ?? 0) > 0
            );
            if (benchAlive !== undefined) return benchAlive;

            const benchAny = matchingIndexes.find((idx) => !activeIndexes.has(idx));
            if (benchAny !== undefined) return benchAny;
        }

        if (slotActiveIndex !== null && matchingIndexes.includes(slotActiveIndex)) {
            return slotActiveIndex;
        }

        const otherSlotActiveIndex = isPlayerSide
            ? slot === 1
                ? this.activePlayerIndex
                : this.activePlayerSecondIndex
            : slot === 1
                ? this.activeEnemyIndex
                : this.activeEnemySecondIndex;

        if (!options.preferBench) {
            const aliveMatching = matchingIndexes.find(
                (idx) => idx !== otherSlotActiveIndex && (party[idx]?.currentHp ?? 0) > 0
            );
            if (aliveMatching !== undefined) return aliveMatching;
        }

        return matchingIndexes[0];
    }

    protected tickTimers(dt: number): void {
        this.shake.player[0] = Math.max(0, this.shake.player[0] - dt);
        this.shake.player[1] = Math.max(0, this.shake.player[1] - dt);
        this.shake.enemy[0] = Math.max(0, this.shake.enemy[0] - dt);
        this.shake.enemy[1] = Math.max(0, this.shake.enemy[1] - dt);
        this.attackTimer.player[0] = Math.max(0, this.attackTimer.player[0] - dt);
        this.attackTimer.player[1] = Math.max(0, this.attackTimer.player[1] - dt);
        this.attackTimer.enemy[0] = Math.max(0, this.attackTimer.enemy[0] - dt);
        this.attackTimer.enemy[1] = Math.max(0, this.attackTimer.enemy[1] - dt);
        const animation = this.activeMoveAnimation;
        if (animation) {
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
                animation.damageResolved = true;
                animation.afterAnimation.splice(0).forEach((effect) => effect());
                this.emitBattleState();
            }
            if (animation.elapsed >= animation.totalDuration) {
                if (!animation.damageResolved) {
                    animation.damageResolved = true;
                    animation.afterAnimation.splice(0).forEach((effect) => effect());
                }
                animation.completed = true;
                this.activeMoveEffect = null;
                this.activeMoveAnimation = null;
                if (this.moveAnimationQueue.length > 0) {
                    this.startNextMoveAnimation();
                } else {
                    const syncFn = this.deferredRequestSync;
                    this.deferredRequestSync = null;
                    syncFn?.();

                    if (this.deferredBattleRequest && this.phase !== "finished") {
                        const nextPhase =
                            this.deferredBattleRequest.phase === "switching" &&
                            !this.forceSwitchSlots.some(Boolean)
                                ? "choosing"
                                : this.deferredBattleRequest.phase;
                        this.phase = nextPhase;
                        this.statusMessage =
                            nextPhase === "choosing"
                                ? `O que ${this.choosingPokemon.name} vai fazer?`
                                : this.deferredBattleRequest.message;
                    }
                    this.deferredBattleRequest = null;
                    this.emitBattleState();
                }
            }
        }
    }

    protected get hasPendingMoveAnimations(): boolean {
        return this.activeMoveAnimation !== null || this.moveAnimationQueue.length > 0;
    }
}