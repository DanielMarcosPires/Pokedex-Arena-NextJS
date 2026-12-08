import type { Scene } from "@/game/engine/scene/Scene";
import {
    getBattleCanvasControlLayout,
    getBattleCanvasSwitchLayout,
    renderBattleScene,
    type BattleSwitchOption,
    type BattleWinnerSide,
    type RenderedMoveEffect,
} from "../../battle/BattleRenderer";
import { renderBattleVignette } from "../../battle/BattleIntroVignette";
import {
    buildPokeballSlots,
    getLeaderArtworkSrc,
    INTRO_VIGNETTE_DURATION,
} from "./state/types";
import { readChoosingInput } from "../emitBattleState/battleInput";
import type { BattleMove } from "../../battle/BattleRules";
import type { BattleCombatant, PartySlotSummary } from "../../battle/BattleStats";
import { toFrontSpriteUrl } from "../../battle/spriteUtils";
import { BattleSceneRequests } from "./requests/BattleSceneRequests";
import { renderBattleVictoryVignette } from "../../battle/BattleVictoryVignette";

interface RectBox {
    x: number;
    y: number;
    width: number;
    height: number;
}

interface AssetLoadEntry {
    key: string;
    src: string;
    crossOrigin: string;
}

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

function includesNumber(list: readonly number[], target: number): boolean {
    for (let i = 0; i < list.length; i += 1) {
        if (list[i] === target) {
            return true;
        }
    }
    return false;
}

function hasPendingSwitchIndex(
    pendingList: unknown,
    partyIndex: number
): boolean {
    if (!Array.isArray(pendingList)) {
        return false;
    }
    for (let i = 0; i < pendingList.length; i += 1) {
        const entry = pendingList[i];
        if (isRecord(entry) && hasOwn(entry, "partyIndex")) {
            if (readFiniteNumber(entry.partyIndex, -1) === partyIndex) {
                return true;
            }
        }
    }
    return false;
}

function readRectBox(candidate: unknown): RectBox {
    if (!isRecord(candidate)) {
        return { x: 0, y: 0, width: 0, height: 0 };
    }
    return {
        x: readFiniteNumber(candidate.x, 0),
        y: readFiniteNumber(candidate.y, 0),
        width: readFiniteNumber(candidate.width, 0),
        height: readFiniteNumber(candidate.height, 0),
    };
}

export class BattleScene extends BattleSceneRequests implements Scene {
    private pointerBound = false;

    async init(): Promise<void> {
        this.resetBattleState();
        this.resetSequentialOnlineTurn();
        this.startBattleMusic();

        this.bindCanvasPointer();
        await this.preloadBattleAssets();
        await this.startSimulatorSession();
        this.emitBattleState();
    }

    restart(): void {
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
            const currentWinner: BattleWinnerSide =
                this.winnerSide === "player" || this.winnerSide === "enemy"
                    ? this.winnerSide
                    : "none";
            const reconciledWinner = this.resolveBattleWinnerSide(currentWinner);
            if (reconciledWinner !== "none" && reconciledWinner !== currentWinner) {
                this.winnerSide = reconciledWinner;
                this.emitBattleState();
            }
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
        const options: BattleSwitchOption[] = [];
        const party = Array.isArray(this.playerParty) ? this.playerParty : [];
        const activeIndexes = Array.isArray(this.activePlayerIndexes)
            ? this.activePlayerIndexes
            : [];

        for (let partyIndex = 0; partyIndex < party.length; partyIndex += 1) {
            const member = resolveCombatant(party[partyIndex]);
            const isActive = includesNumber(activeIndexes, partyIndex);
            const fainted = member.currentHp <= 0;
            const alreadyPending = hasPendingSwitchIndex(
                this.pendingPlayerSwitches,
                partyIndex
            );

            options.push({
                partyIndex,
                name: member.name,
                hp: member.currentHp,
                maxHp: member.maxHp,
                fainted,
                active: isActive,
                disabled: isActive || fainted || alreadyPending,
            });
        }

        return options;
    }

    private canCancelCurrentSwitch(): boolean {
        const choosing = resolveCombatant(this.choosingPokemon);
        return this.phase === "switching" && choosing.currentHp > 0;
    }

    private resolveAliveFeaturedIndex(
        party: readonly BattleCombatant[],
        preferredIndex: number
    ): number {
        const safePreferred = Math.max(0, readFiniteNumber(preferredIndex, 0));
        if (!Array.isArray(party) || party.length === 0) {
            return safePreferred;
        }

        if (safePreferred < party.length) {
            const preferred = resolveCombatant(party[safePreferred]);
            if (preferred.currentHp > 0) {
                return safePreferred;
            }
        }

        for (let i = 0; i < party.length; i += 1) {
            const member = resolveCombatant(party[i]);
            if (member.currentHp > 0) {
                return i;
            }
        }

        return safePreferred < party.length ? safePreferred : 0;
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

        renderBattleScene(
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
                isGuestControl: false,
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
                controlsLocked: false,
            },
            playerPokeballs,
            enemyPokeballs
        );

        if (this.introTimer > 0) {
            const elapsed = INTRO_VIGNETTE_DURATION - this.introTimer;
            const firstPlayer =
                Array.isArray(this.playerParty) && this.playerParty.length > 0
                    ? this.playerParty[0]
                    : createEmptyCombatant();
            const firstEnemy =
                Array.isArray(this.enemyParty) && this.enemyParty.length > 0
                    ? this.enemyParty[0]
                    : createEmptyCombatant();
            renderBattleVignette(ctx, this.assets, {
                width: ctx.canvas.width,
                height: ctx.canvas.height,
                elapsed,
                duration: INTRO_VIGNETTE_DURATION,
                playerLeader: resolveCombatant(firstPlayer),
                enemyLeader: resolveCombatant(firstEnemy),
                playerLabel: this.playerLabel,
                enemyLabel: this.enemyLabel,
            });
        }

        if (this.phase === "finished") {
            const currentWinner: BattleWinnerSide =
                this.winnerSide === "player" || this.winnerSide === "enemy"
                    ? this.winnerSide
                    : "none";
            const reconciledWinner = this.resolveBattleWinnerSide(currentWinner);
            if (reconciledWinner !== "none") {
                const isPlayerWin = reconciledWinner === "player";
                const aliveIndex = isPlayerWin
                    ? this.resolveAliveFeaturedIndex(
                        this.playerParty,
                        this.activePlayerIndex
                    )
                    : this.resolveAliveFeaturedIndex(
                        this.enemyParty,
                        this.activeEnemyIndex
                    );

                const partyList = isPlayerWin ? this.playerParty : this.enemyParty;
                const partyCandidate =
                    Array.isArray(partyList) &&
                        aliveIndex >= 0 &&
                        aliveIndex < partyList.length
                        ? partyList[aliveIndex]
                        : null;
                const fallbackCandidate = isPlayerWin
                    ? resolvedPlayer
                    : resolvedEnemy;
                const featuredPokemon = resolveCombatant(
                    partyCandidate !== null ? partyCandidate : fallbackCandidate
                );

                renderBattleVictoryVignette(ctx, this.assets, {
                    width: ctx.canvas.width,
                    height: ctx.canvas.height,
                    elapsed: this.victoryElapsed,
                    winnerLabel: isPlayerWin ? this.playerLabel : this.enemyLabel,
                    winnerSide: reconciledWinner,
                    featuredPokemon,
                    primaryImageKey: isPlayerWin
                        ? "vignette_player_leader"
                        : "vignette_enemy_leader",
                    fallbackImageKey: isPlayerWin
                        ? `player_${aliveIndex}`
                        : `enemy_${aliveIndex}`,
                });
            }
        }
    }

    destroy(): void {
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

    private pushAssetEntry(
        entries: AssetLoadEntry[],
        key: string,
        rawSrc: unknown
    ): void {
        const cleanSrc = readNonEmptyString(rawSrc, "");
        if (cleanSrc.length === 0) {
            return;
        }
        entries.push({
            key,
            src: cleanSrc,
            crossOrigin: "anonymous",
        });
    }

    private async preloadBattleAssets(): Promise<void> {
        const entries: AssetLoadEntry[] = [];
        const players = Array.isArray(this.playerParty) ? this.playerParty : [];
        const enemies = Array.isArray(this.enemyParty) ? this.enemyParty : [];

        for (let i = 0; i < players.length; i += 1) {
            const p = resolveCombatant(players[i]);
            this.pushAssetEntry(entries, `player_${i}`, p.spriteUrl);
        }

        for (let i = 0; i < enemies.length; i += 1) {
            const e = resolveCombatant(enemies[i]);
            this.pushAssetEntry(entries, `enemy_${i}`, toFrontSpriteUrl(e.spriteUrl));
        }

        const firstPlayer =
            players.length > 0 ? resolveCombatant(players[0]) : createEmptyCombatant();
        const firstEnemy =
            enemies.length > 0 ? resolveCombatant(enemies[0]) : createEmptyCombatant();

        const playerLeaderRaw =
            firstPlayer.name.length > 0
                ? getLeaderArtworkSrc(firstPlayer) || firstPlayer.spriteUrl
                : "";
        const enemyLeaderRaw =
            firstEnemy.name.length > 0
                ? toFrontSpriteUrl(
                    getLeaderArtworkSrc(firstEnemy) || firstEnemy.spriteUrl
                )
                : "";

        this.pushAssetEntry(entries, "vignette_player_leader", playerLeaderRaw);
        this.pushAssetEntry(entries, "vignette_enemy_leader", enemyLeaderRaw);

        await this.assets.loadImages(entries);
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

    private isPointInRect(x: number, y: number, rect: RectBox): boolean {
        return (
            x >= rect.x &&
            x <= rect.x + rect.width &&
            y >= rect.y &&
            y <= rect.y + rect.height
        );
    }

    private handleSwitchClick(
        canvas: HTMLCanvasElement,
        x: number,
        y: number
    ): void {
        const options = this.buildSwitchOptions();
        const canCancel = this.canCancelCurrentSwitch();
        const switchLayout = getBattleCanvasSwitchLayout(
            canvas.width,
            canvas.height,
            options.length,
            canCancel
        );

        const optionRects = Array.isArray(switchLayout.optionRects)
            ? switchLayout.optionRects
            : [];
        for (let i = 0; i < optionRects.length; i += 1) {
            const optRect = readRectBox(optionRects[i]);
            if (this.isPointInRect(x, y, optRect) && i < options.length) {
                const chosen = options[i];
                if (!chosen.disabled) {
                    this.switchPlayerPokemon(chosen.partyIndex);
                }
                return;
            }
        }

        const cancelRect = readRectBox(switchLayout.cancelRect);
        if (
            cancelRect.width > 0 &&
            cancelRect.height > 0 &&
            this.isPointInRect(x, y, cancelRect)
        ) {
            this.cancelPlayerSwitch();
        }
    }

    private handleActionClick(
        canvas: HTMLCanvasElement,
        x: number,
        y: number
    ): void {
        const moveCount = Array.isArray(this.displayedMoves)
            ? this.displayedMoves.length
            : 0;
        const layout = getBattleCanvasControlLayout(
            canvas.width,
            canvas.height,
            moveCount,
            this.phase
        );

        const moveRects = Array.isArray(layout.moveRects)
            ? layout.moveRects
            : [];
        for (let i = 0; i < moveRects.length; i += 1) {
            const moveRect = readRectBox(moveRects[i]);
            if (this.isPointInRect(x, y, moveRect)) {
                this.selectMove(i);
                return;
            }
        }

        const switchRect = readRectBox(layout.switchRect);
        if (
            switchRect.width > 0 &&
            switchRect.height > 0 &&
            this.isPointInRect(x, y, switchRect)
        ) {
            this.requestPlayerSwitch();
            return;
        }

        const restartRect = readRectBox(layout.restartRect);
        if (
            restartRect.width > 0 &&
            restartRect.height > 0 &&
            this.phase === "finished" &&
            this.isPointInRect(x, y, restartRect)
        ) {
            this.restart();
        }
    }

    private handleCanvasPointer = (event: PointerEvent): void => {
        if (!event.isPrimary || event.button !== 0) return;
        if (event.cancelable) event.preventDefault();
        if (this.phase === "executing") return;

        const target = event.currentTarget;
        if (!(target instanceof HTMLCanvasElement)) {
            return;
        }

        const rect = target.getBoundingClientRect();
        if (target.width <= 0 || target.height <= 0) {
            return;
        }

        const scale = Math.min(
            rect.width / target.width,
            rect.height / target.height
        );
        if (scale <= 0 || !Number.isFinite(scale)) {
            return;
        }

        const renderedWidth = target.width * scale;
        const renderedHeight = target.height * scale;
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

        if (this.phase === "switching") {
            this.handleSwitchClick(target, x, y);
            return;
        }

        this.handleActionClick(target, x, y);
    };
}

export type { BattleMove, BattleCombatant, PartySlotSummary };
export type { CanvasPokeballState } from "./state/types";