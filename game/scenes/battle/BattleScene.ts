import type { Scene } from "@/game/engine/scene/Scene";
import type { BattleSwitchOption, RenderedMoveEffect } from "../../battle/BattleRenderer";
import { dispatchCanvasPointer, toCanvasCoords } from "../../battle/rendering/battleCanvasInput";
import { buildSpriteEntries, buildSwitchOptions, renderBattleFrame } from "../../battle/rendering/battleFrame";
import { buildPokeballSlots } from "./state/types";
import { readChoosingInput } from "../emitBattleState/battleInput";
import type { BattleMove } from "../../battle/BattleRules";
import type { BattleCombatant, PartySlotSummary } from "../../battle/BattleStats";
import { BattleSceneRequests } from "./requests/BattleSceneRequests";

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

function hasOwn(record: Record<string, unknown>, key: string): boolean {
    return Object.prototype.hasOwnProperty.call(record, key);
}

function readNonEmptyString(value: unknown, fallback: string): string {
    if (typeof value !== "string") {
        return fallback;
    }
    const clean = value.trim();
    return clean.length > 0 ? clean : fallback;
}

function readFiniteNumber(value: unknown, fallback: number): number {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function createEmptyCombatant(): BattleCombatant {
    return {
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
        statStages: {
            attack: 0,
            defense: 0,
            specialAttack: 0,
            specialDefense: 0,
            speed: 0,
        },
    } as BattleCombatant;
}

function resolveCombatant(candidate: unknown): BattleCombatant {
    if (!isRecord(candidate) || !hasOwn(candidate, "name")) {
        return createEmptyCombatant();
    }
    if (typeof candidate.name !== "string" || candidate.name.trim().length === 0) {
        return createEmptyCombatant();
    }
    return candidate as unknown as BattleCombatant;
}

function resolveEffect(effect: unknown): RenderedMoveEffect {
    if (!isRecord(effect) || !hasOwn(effect, "moveName")) {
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

    const fromRecord = hasOwn(effect, "from") ? effect.from : {};
    const toRecord = hasOwn(effect, "to") ? effect.to : {};
    const fromX = isRecord(fromRecord) ? readFiniteNumber(fromRecord.x, 0) : 0;
    const fromY = isRecord(fromRecord) ? readFiniteNumber(fromRecord.y, 0) : 0;
    const toX = isRecord(toRecord) ? readFiniteNumber(toRecord.x, 0) : 0;
    const toY = isRecord(toRecord) ? readFiniteNumber(toRecord.y, 0) : 0;

    return {
        moveName: readNonEmptyString(effect.moveName, ""),
        moveType: readNonEmptyString(
            effect.moveType,
            "normal"
        ) as RenderedMoveEffect["moveType"],
        moveCategory: readNonEmptyString(
            effect.moveCategory,
            "physical"
        ) as RenderedMoveEffect["moveCategory"],
        boostStat: readNonEmptyString(
            effect.boostStat,
            "attack"
        ) as RenderedMoveEffect["boostStat"],
        from: { x: fromX, y: fromY },
        to: { x: toX, y: toY },
        elapsed: readFiniteNumber(effect.elapsed, 0),
        duration: readFiniteNumber(effect.duration, 0),
    };
}

export class BattleScene extends BattleSceneRequests implements Scene {
    private pointerBound = false;
    private lifecycle = 0;

    async init(): Promise<void> {
        const lifecycle = ++this.lifecycle;
        this.resetBattleState();
        this.resetSequentialOnlineTurn();
        this.startBattleMusic();

        this.bindCanvasPointer();
        await this.assets.loadImages(buildSpriteEntries(this.participants));
        if (lifecycle !== this.lifecycle) return;
        await this.startSimulatorSession();
        if (lifecycle === this.lifecycle) this.emitBattleState();
    }

    restart(): void {
        if (this.remoteOpponent) return;
        this.simulator.stop();
        this.resetBattleState();
        this.resetSequentialOnlineTurn();
        this.startBattleMusic();

        void this.startSimulatorSession().catch((error: unknown) =>
            this.handleSimulatorError(
                error instanceof Error ? error : new Error(String(error))
            )
        );
    }

    update(dt: number): void {
        this.tickTimers(dt);
        this.emitCachedRemoteOpponentRequest();

        if (this.activeTerrain !== "none") {
            this.terrainElapsed += dt;
        }

        if (this.phase === "finished") {
            this.victoryElapsed += dt;
            return;
        }

        if (this.introTimer > 0) {
            this.introTimer = Math.max(0, this.introTimer - dt);
            return;
        }

        if (this.phase === "choosing" || this.phase === "targeting") {
            const action = readChoosingInput(
                this.engine.input,
                this.selectedMoveIndex,
                this.displayedMoves.length
            );
            if (action.type === "select") {
                this.selectedMoveIndex = action.index;
                this.emitBattleState();
            } else if (action.type === "confirm") {
                this.selectMove(this.selectedMoveIndex);
            }
        }
    }

    private buildSwitchOptions(): BattleSwitchOption[] {
        return buildSwitchOptions(this.playerParty, new Set(this.activePlayerIndexes), this.switchSlots);
    }

    private canCancelCurrentSwitch(): boolean {
        return this.phase === "switching" && !this.needsForcedSwitch();
    }

    private get participants() {
        return {
            ownParty: this.playerParty,
            enemyParty: this.enemyParty,
            ownName: this.playerLabel,
            enemyName: this.enemyLabel,
        };
    }

    render(ctx: CanvasRenderingContext2D): void {
        const switchOptions =
            this.phase === "switching" ? this.buildSwitchOptions() : [];
        const canCancelSwitch =
            this.phase === "switching" ? this.canCancelCurrentSwitch() : false;

        let selectedMoveName = "";
        if (
            Array.isArray(this.displayedMoves) &&
            this.selectedMoveIndex >= 0 &&
            this.selectedMoveIndex < this.displayedMoves.length
        ) {
            const moveCandidate = this.displayedMoves[this.selectedMoveIndex];
            if (isRecord(moveCandidate)) {
                selectedMoveName = readNonEmptyString(moveCandidate.name, "");
            }
        }

        const playerPokeballs = buildPokeballSlots(
            this.playerParty,
            this.activePlayerIndexes
        );
        const enemyPokeballs = buildPokeballSlots(
            this.enemyParty,
            this.activeEnemyIndexes
        );
        const rawPlayerSecond = readFiniteNumber(this.activePlayerSecondIndex, -1);
        const rawEnemySecond = readFiniteNumber(this.activeEnemySecondIndex, -1);
        const resolvedPlayer = resolveCombatant(this.player);
        const resolvedEnemy = resolveCombatant(this.enemy);
        const resolvedPlayerSecond = resolveCombatant(this.playerSecond);
        const resolvedEnemySecond = resolveCombatant(this.enemySecond);

        renderBattleFrame(
            ctx,
            this.engine,
            this.assets,
            {
                width: ctx.canvas.width,
                height: ctx.canvas.height,

                currentTurn: this.currentTurn,
                activeTerrain: this.activeTerrain,
                terrainElapsed: this.terrainElapsed,

                terrainRemainingTurns: this.terrainRemainingTurns,

                phase: this.phase,
                statusMessage: this.statusMessage,
                selectedMoveName,
                activePlayerIndex: this.activePlayerIndex,
                activeEnemyIndex: this.activeEnemyIndex,
                player: resolvedPlayer,
                enemy: resolvedEnemy,
                playerSecond: resolvedPlayerSecond,
                enemySecond: resolvedEnemySecond,
                activePlayerSecondIndex: rawPlayerSecond >= 0 ? rawPlayerSecond : -1,
                activeEnemySecondIndex: rawEnemySecond >= 0 ? rawEnemySecond : -1,
                isDoubles: this.ruleset.format === "doubles",
                targetOptions: this.targetOptions,
                switchOptions,
                canCancelSwitch,
                moves: this.displayedMoves,
                selectedMoveIndex: this.selectedMoveIndex,
                canvasControlsVisible: true,
                moveTargetTypes: [],
                moveTargetTypesSecond: [],
                playerPokeballs,
                enemyPokeballs,
                shake: this.shake,
                attackTimer: this.attackTimer,
                activeMoveEffect: resolveEffect(this.activeMoveEffect),
                introTimer: this.introTimer,
                victoryElapsed: this.victoryElapsed,
                winnerSide:
                    this.winnerSide === "player" || this.winnerSide === "enemy"
                        ? this.winnerSide
                        : "none",
                controlsLocked: this.remoteOpponent && (this.phase === "executing" || this.phase === "finished"),
            },
            this.participants
        );
    }

    destroy(): void {
        this.lifecycle++;
        this.unbindCanvasPointer();
        this.music.destroy();
        this.simulator.stop();
        this.assets.clear();
    }

    private bindCanvasPointer(): void {
        this.unbindCanvasPointer();
        this.canvasPointerTarget = this.engine.canvasElement;
        if (this.canvasPointerTarget !== null) {
            this.canvasPointerTarget.addEventListener(
                "pointerdown",
                this.handleCanvasPointer
            );
            this.pointerBound = true;
        } else {
            this.pointerBound = false;
        }
    }

    private unbindCanvasPointer(): void {
        if (!this.pointerBound) return;
        if (this.canvasPointerTarget !== null) {
            this.canvasPointerTarget.removeEventListener(
                "pointerdown",
                this.handleCanvasPointer
            );
        }
        this.canvasPointerTarget = null;
        this.pointerBound = false;
    }

    private async startSimulatorSession(): Promise<void> {
        await this.simulator.start(
            this.ruleset,
            this.playerParty,
            this.enemyParty,
            {
                onRequest: (request) => this.handleSimulatorRequest(request),
                onOpponentRequest: (request) =>
                    this.handleRemoteOpponentRequest(request),
                onProtocol: (chunk) => this.handleSimulatorProtocol(chunk),
                onError: (error, side) => this.handleSimulatorError(error, side),
            },
            { player: this.playerLabel, enemy: this.enemyLabel },
            { opponentControl: this.remoteOpponent ? "remote" : "ai" }
        );
    }

    private handleCanvasPointer = (event: PointerEvent): void => {
        if (!event.isPrimary || event.button !== 0 || this.introTimer > 0) return;
        if (event.cancelable) event.preventDefault();
        const canvas = event.currentTarget;
        if (!(canvas instanceof HTMLCanvasElement)) return;
        const position = toCanvasCoords(
            event.clientX, event.clientY, canvas.getBoundingClientRect(), canvas.width, canvas.height
        );
        if (!position) return;
        dispatchCanvasPointer({
            ...position,
            canvasWidth: canvas.width,
            canvasHeight: canvas.height,
            renderState: {
                phase: this.phase,
                moves: this.displayedMoves,
                targetOptions: this.targetOptions,
                switchOptions: this.phase === "switching" ? this.buildSwitchOptions() : [],
                canCancelSwitch: this.canCancelCurrentSwitch(),
            },
            controls: {
                locked: this.remoteOpponent && this.phase === "finished",
                onSelectMove: index => this.selectMove(index),
                onSelectTarget: index => this.selectMove(index),
                onRequestSwitch: () => this.requestPlayerSwitch(),
                onSelectSwitch: index => this.switchPlayerPokemon(index),
                onCancelSwitch: () => this.cancelPlayerSwitch(),
                onRestart: () => this.restart(),
            },
        });
    };
}

export type { BattleMove, BattleCombatant, PartySlotSummary };
export type { CanvasPokeballState } from "./state/types";