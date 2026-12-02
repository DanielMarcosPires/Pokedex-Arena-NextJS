import type { Scene } from "@/game/engine/scene/Scene";
import {
    getBattleCanvasControlLayout,
    getBattleCanvasSwitchLayout,
    renderBattleScene,
    type BattleSwitchOption,
} from "../battle/BattleRenderer";
import { renderBattleVignette } from "../battle/BattleIntroVignette";
import { renderBattleVictoryVignette } from "../battle/BattleVictoryVignette";
import {
    buildPokeballSlots,
    getLeaderArtworkSrc,
    INTRO_VIGNETTE_DURATION,
} from "./battle-scene/types";
import { readChoosingInput } from "./emitBattleState/battleInput";
import type { BattleMove } from "../battle/BattleRules";
import type { BattleCombatant, PartySlotSummary } from "../battle/BattleStats";
import { toFrontSpriteUrl } from "../battle/spriteUtils";
import { BattleSceneRequests } from "./battle-scene/BattleSceneRequests";

export class BattleScene extends BattleSceneRequests implements Scene {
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
        return this.playerParty.map((member, partyIndex) => {
            const isActive = this.activePlayerIndexes.includes(partyIndex);
            const fainted = member.currentHp <= 0;
            const alreadyPending = this.pendingPlayerSwitches.some(
                (pending) => pending.partyIndex === partyIndex
            );
            return {
                partyIndex,
                name: member.name,
                hp: member.currentHp,
                maxHp: member.maxHp,
                fainted,
                active: isActive,
                disabled: isActive || fainted || alreadyPending,
            };
        });
    }

    private canCancelCurrentSwitch(): boolean {
        return this.phase === "switching" && (this.choosingPokemon?.currentHp ?? 0) > 0;
    }

    render(ctx: CanvasRenderingContext2D): void {
        const switchOptions =
            this.phase === "switching" ? this.buildSwitchOptions() : undefined;
        const canCancelSwitch =
            this.phase === "switching" ? this.canCancelCurrentSwitch() : false;

        renderBattleScene(ctx, this.engine, this.assets, {
            width: ctx.canvas.width,
            height: ctx.canvas.height,
            phase: this.phase,
            statusMessage: this.statusMessage,
            selectedMoveName: this.displayedMoves[this.selectedMoveIndex]?.name ?? "",
            activePlayerIndex: this.activePlayerIndex,
            activeEnemyIndex: this.activeEnemyIndex,
            player: this.player,
            enemy: this.enemy,
            playerSecond: this.playerSecond,
            enemySecond: this.enemySecond,
            activePlayerSecondIndex: this.activePlayerSecondIndex ?? undefined,
            activeEnemySecondIndex: this.activeEnemySecondIndex ?? undefined,
            isDoubles: this.ruleset.format === "doubles",
            targetOptions: this.targetOptions,
            switchOptions,
            canCancelSwitch,
            moves: this.displayedMoves,
            selectedMoveIndex: this.selectedMoveIndex,
            playerPokeballs: buildPokeballSlots(this.playerParty, this.activePlayerIndexes),
            enemyPokeballs: buildPokeballSlots(this.enemyParty, this.activeEnemyIndexes),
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
        this.simulator.stop();
        this.assets.clear();
    }

    private bindCanvasPointer(): void {
        this.canvasPointerTarget = this.engine.canvasElement;
        this.canvasPointerTarget.addEventListener(
            "pointerdown",
            this.handleCanvasPointer
        );
    }

    private async preloadBattleAssets(): Promise<void> {
        const playerLeaderSrc =
            getLeaderArtworkSrc(this.playerParty[0]) || this.playerParty[0]?.spriteUrl;
        const enemyLeaderSrc = toFrontSpriteUrl(
            getLeaderArtworkSrc(this.enemyParty[0]) || this.enemyParty[0]?.spriteUrl
        );

        const entries = [
            ...this.playerParty.map((p, i) => ({
                key: `player_${i}`,
                src: p.spriteUrl,
                crossOrigin: "anonymous",
            })),
            ...this.enemyParty.map((e, i) => ({
                key: `enemy_${i}`,
                src: toFrontSpriteUrl(e.spriteUrl),
                crossOrigin: "anonymous",
            })),
            ...(playerLeaderSrc
                ? [{ key: "vignette_player_leader", src: playerLeaderSrc, crossOrigin: "anonymous" }]
                : []),
            ...(enemyLeaderSrc
                ? [{ key: "vignette_enemy_leader", src: enemyLeaderSrc, crossOrigin: "anonymous" }]
                : []),
        ].filter((entry) => Boolean(entry.src));

        await this.assets.loadImages(entries);
    }

    private async startSimulatorSession(): Promise<void> {
        await this.simulator.start(
            this.ruleset,
            this.playerParty,
            this.enemyParty,
            {
                onRequest: (request) => this.handleSimulatorRequest(request),
                onOpponentRequest: (request) => this.handleRemoteOpponentRequest(request),
                onProtocol: (chunk) => this.handleSimulatorProtocol(chunk),
                onError: (error) => this.handleSimulatorError(error),
            },
            { player: this.playerLabel, enemy: this.enemyLabel },
            { opponentControl: this.remoteOpponent ? "remote" : "ai" }
        );
    }

    private handleCanvasPointer = (event: PointerEvent): void => {
        if (this.phase === "executing") return;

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

        if (this.phase === "switching") {
            const options = this.buildSwitchOptions();
            const canCancel = this.canCancelCurrentSwitch();
            const switchLayout = getBattleCanvasSwitchLayout(
                canvas.width,
                canvas.height,
                options.length,
                canCancel
            );

            const optionIndex = switchLayout.optionRects.findIndex(
                (optRect) =>
                    x >= optRect.x &&
                    x <= optRect.x + optRect.width &&
                    y >= optRect.y &&
                    y <= optRect.y + optRect.height
            );
            if (optionIndex >= 0) {
                const chosen = options[optionIndex];
                if (chosen && !chosen.disabled) {
                    this.switchPlayerPokemon(chosen.partyIndex);
                }
                return;
            }

            const cancelRect = switchLayout.cancelRect;
            if (
                cancelRect &&
                x >= cancelRect.x &&
                x <= cancelRect.x + cancelRect.width &&
                y >= cancelRect.y &&
                y <= cancelRect.y + cancelRect.height
            ) {
                this.cancelPlayerSwitch();
            }
            return;
        }

        const layout = getBattleCanvasControlLayout(
            canvas.width,
            canvas.height,
            this.displayedMoves.length,
            this.phase
        );

        const moveIndex = layout.moveRects.findIndex(
            (moveRect) =>
                x >= moveRect.x &&
                x <= moveRect.x + moveRect.width &&
                y >= moveRect.y &&
                y <= moveRect.y + moveRect.height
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
            this.phase === "finished" &&
            x >= restartRect.x &&
            x <= restartRect.x + restartRect.width &&
            y >= restartRect.y &&
            y <= restartRect.y + restartRect.height
        ) {
            this.restart();
        }
    };
}

export type { BattleMove, BattleCombatant, PartySlotSummary };
export type { CanvasPokeballState } from "./battle-scene/types";