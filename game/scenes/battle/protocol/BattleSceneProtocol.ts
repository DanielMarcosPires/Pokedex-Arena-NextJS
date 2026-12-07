import type { BattleTerrain } from "@/game/battle/animations/effects/TerrainEffects";
import { BattleSceneProtocolAnimations } from "./BattleSceneProtocolAnimations";
import {
    getBattleMoveForGeneration,
    getPokemonTypesForGeneration,
} from "../../../battle/pokemonShowdownSimulator";
import { playHitEffectivenessAudio } from "../../../battle/BattleSoundEffects";
import type { DeferredBattleRequest, QueuedMoveAnimation } from "../../battle-scene/types";
import { VICTORY_MUSIC } from "../../battle-scene/types";

const EMPTY_DEFERRED_REQUEST: DeferredBattleRequest = {} as DeferredBattleRequest;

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

function resolveCombatantSpeciesName(species: string, fallbackName: string): string {
    const trimmed = readNonEmptyStr(species, "");
    return trimmed.length > 0 ? trimmed : readNonEmptyStr(fallbackName, "");
}

function readPartAt(parts: readonly string[], index: number): string {
    if (!Array.isArray(parts) || index < 0 || index >= parts.length) return "";
    return readNonEmptyStr(parts[index], "");
}

function parseNumericBoost(rawAmount: string): number {
    const trimmed = readNonEmptyStr(rawAmount, "");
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

function resolveBattleTerrain(
    effect: string
): BattleTerrain {
    const normalized = effect
        .replace(/^move:\s*/i, "")
        .replace(/[^a-zA-Z]/g, "")
        .toLowerCase();

    switch (normalized) {
        case "grassyterrain":
            return "grassy";

        case "electricterrain":
            return "electric";

        case "mistyterrain":
            return "misty";

        case "psychicterrain":
            return "psychic";

        default:
            return "none";
    }
}


export abstract class BattleSceneProtocol extends BattleSceneProtocolAnimations {
    private hasTrackedLatestAnim = false;
    private trackedLatestAnim: QueuedMoveAnimation = createEmptyProtocolAnimation();
    private hasTrackedCurrentMove = false;
    private trackedCurrentMove: QueuedMoveAnimation = createEmptyProtocolAnimation();
    private hasTrackedPendingMove = false;
    private trackedPendingMove: QueuedMoveAnimation = createEmptyProtocolAnimation();

    private setSubstituteState(
        actor: string,
        active: boolean
    ): void {
        const side = this.getSideFromActor(actor);
        const slot = this.getActorSlot(actor);

        const party = side === "player"
            ? this.playerParty
            : this.enemyParty;

        const activeIndexes = side === "player"
            ? this.activePlayerIndexes
            : this.activeEnemyIndexes;

        const partyIndex = activeIndexes[slot];
        const pokemon = party[partyIndex];

        if (!pokemon) return;

        pokemon.hasSubstitute = active;
    }

    private handleTurnCommand(parts: readonly string[]): void {
        const turn = Number(readPartAt(parts, 2));

        if (!Number.isInteger(turn) || turn <= 0) return;

        const latest = this.resolveLatestQueuedAnimation();

        this.deferStateUpdate(
            latest.anim,
            latest.found,
            () => {
                this.setCurrentTurn(turn);
            }
        );
    }

    private handleTerrainCommand(
        command: "-fieldstart" | "-fieldend",
        effect: string
    ): void {
        const terrain = resolveBattleTerrain(effect);

        if (terrain === "none") return;

        const latest = this.resolveLatestQueuedAnimation();

        this.deferStateUpdate(
            latest.anim,
            latest.found,
            () => {
                if (command === "-fieldstart") {
                    this.setTerrain(terrain);
                } else if (this.activeTerrain === terrain) {
                    this.setTerrain("none");
                }
            }
        );
    }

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
        this.statusMessage = readNonEmptyStr(message, "");
    }

    private hasAliveBenchForPlayer(): boolean {
        const actives = this.activePlayerIndexes;
        for (let i = 0; i < this.playerParty.length; i += 1) {
            let isActive = false;
            for (let j = 0; j < actives.length; j += 1) {
                if (actives[j] === i) {
                    isActive = true;
                    break;
                }
            }
            if (!isActive && readFiniteNum(this.playerParty[i].currentHp, 0) > 0) {
                return true;
            }
        }
        return false;
    }

    private markForcedSwitchSlotForPlayerFaint(actor: string): void {
        const safeActor = readNonEmptyStr(actor, "");
        if (safeActor.indexOf("p1") !== 0) return;
        if (this.phase === "finished") return;
        if (!this.hasAliveBenchForPlayer()) return;

        const slot = this.getActorSlot(safeActor);
        if (slot >= 0 && slot < this.forceSwitchSlots.length) {
            this.forceSwitchSlots[slot] = true;
        }
        if (slot >= 0 && slot < this.pendingChoices.length) {
            if (readNonEmptyStr(this.pendingChoices[slot], "") !== "pass") {
                this.pendingChoices[slot] = "";
            }
        }
    }

    protected handleSimulatorProtocol(chunk: string): void {
        console.log("[BATTLE PROTOCOL]", chunk);
        let latestMoveAnim: QueuedMoveAnimation = this.hasTrackedPendingMove
            ? this.trackedPendingMove
            : this.hasTrackedCurrentMove
                ? this.trackedCurrentMove
                : createEmptyProtocolAnimation();
        let hasLatestMoveAnim =
            this.hasTrackedPendingMove || this.hasTrackedCurrentMove;

        const lines = readNonEmptyStr(chunk, "").split("\n");
        for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
            const line = lines[lineIndex];
            const parts = line.split("|");
            const command = readPartAt(parts, 1);
            if (command.length === 0) continue;

            const actor = readPartAt(parts, 2);
            const colonIdx = actor.indexOf(":");
            const actorName =
                colonIdx >= 0 ? actor.slice(colonIdx + 1).trim() : actor.trim();

            if (command === "turn") {
                const emptyAnim = createEmptyProtocolAnimation();
                this.currentProtocolMove = emptyAnim;
                this.hasCurrentProtocolMove = false;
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
                    this.hasCurrentProtocolMove = true;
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
        if (hasAnim) {
            if (!anim.completed && !anim.damageResolved) {
                anim.afterAnimation.push(effect);
            } else {
                effect();
            }

            return;
        }

        const latest = this.resolveLatestQueuedAnimation();

        if (
            latest.found &&
            !latest.anim.completed &&
            !latest.anim.damageResolved
        ) {
            latest.anim.afterAnimation.push(effect);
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
        const safeActor = readNonEmptyStr(actor, "");
        const isPlayer = safeActor.startsWith("p1");

        const applySwitch = () => {
            this.setSubstituteState(safeActor, false);

            this.updateActivePokemon(
                safeActor,
                details,
                condition
            );

            if (isPlayer) {
                const slot = this.getActorSlot(safeActor);

                if (slot >= 0 && slot < this.forceSwitchSlots.length) {
                    this.forceSwitchSlots[slot] = false;
                }

                if (
                    !this.forceSwitchSlots.some(Boolean) &&
                    this.deferredBattleRequest.phase === "switching"
                ) {
                    this.deferredBattleRequest = EMPTY_DEFERRED_REQUEST;
                    this.hasDeferredBattleRequest = false;
                }
            }

            this.setBattleMessage(
                `Vai, ${readNonEmptyStr(actorName, "Pokémon")}!`
            );

            this.emitBattleState();
        };

        const latest = this.resolveLatestQueuedAnimation();

        if (
            this.hasPendingMoveAnimations &&
            latest.found &&
            !latest.anim.completed &&
            !latest.anim.damageResolved
        ) {
            latest.anim.afterAnimation.push(applySwitch);
            return;
        }

        applySwitch();
    }

    protected resolveEventTargetAnim(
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

    private getDamageSource(
        parts: readonly string[]
    ): string {
        const source = parts.find(
            part => part.startsWith("[from]")
        );

        return source
            ? source.slice(6).trim().toLowerCase()
            : "";
    }

    private handleProtocolEvent(
        command: string,
        actor: string,
        actorName: string,
        parts: readonly string[],
        eventAnim: QueuedMoveAnimation,
        hasEventAnim: boolean
    ): void {
        const resolvedTarget = this.resolveEventTargetAnim(eventAnim, hasEventAnim);
        const targetAnim = resolvedTarget.anim;
        const hasTargetAnim = resolvedTarget.found;
        const safeName = readNonEmptyStr(actorName, "Pokémon");

        switch (command) {
            case "turn":
                this.handleTurnCommand(parts);
                break;
            case "-damage":
            case "-heal": {
                const previousEffectCount =
                    targetAnim.afterAnimation.length;

                const source = this.getDamageSource(parts);

                const isRecoil = source === "recoil";
                const isDrain = source === "drain";

                const isDirectDamage =
                    command === "-damage" && source === "";

                const effectiveness =
                    hasTargetAnim && isDirectDamage
                        ? readFiniteNum(
                            targetAnim.nextDamageEffectiveness,
                            1
                        )
                        : 1;

                if (hasTargetAnim && isDirectDamage) {
                    targetAnim.nextDamageEffectiveness = 1;
                }

                this.deferStateUpdate(targetAnim, hasTargetAnim, () => {
                    const conditionText = readPartAt(parts, 3);

                    this.updatePokemonCondition(
                        actor,
                        conditionText
                    );

                    if (command === "-heal") {
                        this.setBattleMessage(
                            isDrain
                                ? `${safeName} absorveu energia!`
                                : `${safeName} recuperou HP.`
                        );

                        return;
                    }

                    const side = this.getSideFromActor(actor);
                    const slot = this.getActorSlot(actor);

                    this.shake[side][slot] = 0.42;

                    this.setBattleMessage(
                        isRecoil
                            ? `${safeName} sofreu dano de recuo!`
                            : `${safeName} sofreu dano!`
                    );

                    if (
                        conditionText.includes("0 fnt") ||
                        conditionText.startsWith("0/")
                    ) {
                        this.markForcedSwitchSlotForPlayerFaint(
                            actor
                        );
                    }

                    playHitEffectivenessAudio(effectiveness, 0.8);

                    this.engine.events.emit("battle:audio", {
                        kind: "hit",
                        effectiveness,
                    });
                });

                // Apenas danos diretos são candidatos
                // a impactos de golpes múltiplos.
                if (
                    isDirectDamage &&
                    hasTargetAnim &&
                    targetAnim.afterAnimation.length >
                    previousEffectCount
                ) {
                    targetAnim.impactBoundaries ??= [];

                    targetAnim.impactBoundaries.push(
                        targetAnim.afterAnimation.length
                    );
                }

                break;
            }
            case "faint":
                this.deferStateUpdate(
                    targetAnim,
                    hasTargetAnim,
                    () => {
                        this.setSubstituteState(actor, false);

                        this.updatePokemonCondition(actor, "0 fnt");

                        this.setBattleMessage(
                            `${safeName} desmaiou!`
                        );

                        this.markForcedSwitchSlotForPlayerFaint(actor);
                    }
                );
                break;
            case "-status":
                this.deferStateUpdate(targetAnim, hasTargetAnim, () => {
                    this.setPokemonStatus(actor, readPartAt(parts, 3));
                    this.setBattleMessage(
                        `${safeName} recebeu uma condição de estado.`
                    );
                });
                break;
            case "-curestatus":
                this.deferStateUpdate(targetAnim, hasTargetAnim, () => {
                    this.setPokemonStatus(actor, "");
                    this.setBattleMessage(
                        `${safeName} não está mais com condição de estado.`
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
                        `${safeName} teve seus atributos alterados.`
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
                this.deferStateUpdate(
                    targetAnim,
                    hasTargetAnim,
                    () => {
                        this.setBattleMessage(
                            `Não afetou ${safeName}!`
                        );
                    }
                );

                break;
            case "-crit":
                this.deferStateUpdate(targetAnim, hasTargetAnim, () => {
                    this.setBattleMessage("Golpe crítico!");
                });
                break;
            case "win":
                this.deferStateUpdate(targetAnim, hasTargetAnim, () => {
                    this.phase = "finished";
                    const rawWinner = readPartAt(parts, 2).toLowerCase();
                    const playerLower = readNonEmptyStr(this.playerLabel, "").toLowerCase();
                    this.winnerSide =
                        rawWinner === playerLower ? "player" : "enemy";
                    this.deferredBattleRequest = EMPTY_DEFERRED_REQUEST;
                    this.hasDeferredBattleRequest = false;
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
                    this.hasDeferredBattleRequest = false;
                    this.setBattleMessage("A batalha terminou empatada.");
                });
                break;
            case "-miss":
                const target = readPartAt(parts, 3);

                const targetName = target
                    .replace(/^p[12][a-z]?:\s*/i, "")
                    .trim();

                this.deferStateUpdate(
                    targetAnim,
                    hasTargetAnim,
                    () => {
                        this.setBattleMessage(
                            targetName
                                ? `${targetName} evitou o ataque!`
                                : `${safeName} errou o ataque!`
                        );
                    }
                );

                break;

            case "-fail":
                this.deferStateUpdate(targetAnim, hasTargetAnim, () => {
                    this.setBattleMessage("Mas falhou!");
                });
                break;

            case "-notarget":
                this.deferStateUpdate(targetAnim, hasTargetAnim, () => {
                    this.setBattleMessage("Não havia um alvo disponível!");
                });
                break;

            case "-prepare":
                this.deferStateUpdate(targetAnim, hasTargetAnim, () => {
                    const moveName = readPartAt(parts, 3);

                    this.setBattleMessage(
                        `${safeName} está preparando ${moveName}!`
                    );
                });
                break;

            case "-mustrecharge":
                this.deferStateUpdate(targetAnim, hasTargetAnim, () => {
                    this.setBattleMessage(
                        `${safeName} precisa recarregar!`
                    );
                });
                break;

            case "-hitcount": {
                const hits = Number(readPartAt(parts, 3));

                if (
                    hasTargetAnim &&
                    !targetAnim.damageResolved &&
                    Number.isInteger(hits) &&
                    hits > 1 &&
                    targetAnim.impactBoundaries?.length === hits
                ) {
                    targetAnim.multiHit = true;

                    targetAnim.totalDuration +=
                        (hits - 1) * 0.45;
                }

                this.deferStateUpdate(
                    targetAnim,
                    hasTargetAnim,
                    () => {
                        this.setBattleMessage(
                            `Atingiu ${hits} vezes!`
                        );
                    }
                );

                console.log("[MULTI HIT DEBUG]", {
                    move: targetAnim.move.name,
                    hits,
                    hasTargetAnim,
                    multiHit: targetAnim.multiHit,
                    boundaries: targetAnim.impactBoundaries,
                    damageResolved: targetAnim.damageResolved,
                    effects: targetAnim.afterAnimation.length,
                });
                break;
            }

            case "cant": {
                const reason = readPartAt(parts, 3);

                const messages: Record<string, string> = {
                    par: `${safeName} está paralisado!`,
                    slp: `${safeName} está dormindo!`,
                    frz: `${safeName} está congelado!`,
                    flinch: `${safeName} recuou!`,
                    recharge: `${safeName} está recarregando!`,
                };

                this.deferStateUpdate(targetAnim, hasTargetAnim, () => {
                    this.setBattleMessage(
                        messages[reason] ??
                        `${safeName} não conseguiu atacar!`
                    );
                });
                break;
            }
            case "-activate":
            case "-singleturn":
            case "-singlemove": {
                const effect = readPartAt(parts, 3)
                    .replace(/^move:\s*/i, "")
                    .trim()
                    .toLowerCase();

                if (
                    command === "-activate" &&
                    effect === "substitute"
                ) {
                    const tookDamage = parts.includes("[damage]");

                    this.deferStateUpdate(
                        targetAnim,
                        hasTargetAnim,
                        () => {
                            if (tookDamage) {
                                const side = this.getSideFromActor(actor);
                                const slot = this.getActorSlot(actor);

                                this.shake[side][slot] = 0.42;
                            }

                            this.setBattleMessage(
                                tookDamage
                                    ? `O substituto de ${safeName} recebeu o ataque!`
                                    : `O substituto protegeu ${safeName}!`
                            );
                        }
                    );

                    break;
                }

                const messages: Record<string, string> = {
                    protect: `${safeName} se protegeu!`,
                    detect: `${safeName} se protegeu!`,
                    endure: `${safeName} resistiu ao ataque!`,
                    "king's shield": `${safeName} se protegeu!`,
                    "spiky shield": `${safeName} se protegeu com espinhos!`,
                    "baneful bunker": `${safeName} se protegeu!`,
                    "obstruct": `${safeName} bloqueou o ataque!`,
                    "silk trap": `${safeName} se protegeu com uma teia!`,
                    "burning bulwark": `${safeName} se protegeu!`,
                    "wide guard": `${safeName} protegeu sua equipe!`,
                    "quick guard": `${safeName} protegeu sua equipe!`,
                    "magic coat": `${safeName} utilizou uma barreira mágica!`,
                    "destiny bond": `${safeName} está tentando levar o adversário consigo!`,
                };

                const message = messages[effect];

                if (message) {
                    this.deferStateUpdate(
                        targetAnim,
                        hasTargetAnim,
                        () => {
                            this.setBattleMessage(message);
                        }
                    );
                }

                break;
            }
            case "-start":
            case "-end": {
                const effect = readPartAt(parts, 3)
                    .replace(/^move:\s*/i, "")
                    .trim()
                    .toLowerCase();

                if (effect !== "substitute") break;

                const active = command === "-start";

                this.deferStateUpdate(
                    targetAnim,
                    hasTargetAnim,
                    () => {
                        this.setSubstituteState(actor, active);

                        this.setBattleMessage(
                            active
                                ? `${safeName} criou um substituto!`
                                : `O substituto de ${safeName} desapareceu!`
                        );
                    }
                );

                break;
            }
            case "-fieldstart":
            case "-fieldend": {
                const effect = readPartAt(parts, 2);

                this.handleTerrainCommand(command, effect);

                break;
            }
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