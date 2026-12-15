"use client";

import { useEffect, useMemo } from "react";
import { BattleMusicController } from "@/game/battle/BattleMusic";
import { ONLINE_BATTLE_MUSIC } from "@/game/battle/audio/onlineBattleMusic";
import { guestField } from "./adapters/onlineBattleMirror";
import type { BattleCombatant } from "@/game/battle/BattleStats";
import type { HudState } from "@/components/game/battle-hud/types";
import type {
    BattleRuleset,
    SimulatorRequest,
} from "@/game/battle/pokemonShowdownSimulator";
import type { BattleRoomActions } from "../../game-canvas/BattleArenaStage";
import { VICTORY_MUSIC, buildPokeballSlots } from "@/game/scenes/battle/state/types";
import type { BattleRenderState } from "@/game/battle/BattleRenderer";
import { BattleStageView, EMPTY_COMBATANT } from "./BattleStageView";
import { buildValidatedCombatant, getRenderedCombatant } from "./adapters/onlineBattleRenderAdapter";
import { buildDisplayMoves, buildOnlineBattleViewModel } from "./state/onlineBattleViewModel";
import { useOnlineBattleChoices } from "./hooks/useOnlineBattleChoices";

interface OnlineBattleViewProps {
    room: BattleRoomActions;
    battleState: HudState;
    request: SimulatorRequest;
    ownerParty: BattleCombatant[];
    guestParty: BattleCombatant[];
    ruleset: BattleRuleset;
    playerName: string;
    opponentName: string;
    onSubmitChoice: (choice: string) => Promise<void>;
    onReturnToRoom: () => void;
}

// Adapt the remote stream to the same local perspective used by BattleScene.
export function OnlineBattleView({
    room,
    battleState: snapshot,
    request,
    ownerParty: baseFoe,
    guestParty: baseSelf,
    ruleset,
    playerName: selfName,
    opponentName: foeName,
    onSubmitChoice,
    onReturnToRoom,
}: OnlineBattleViewProps) {
    const battleState = useMemo(() => guestField(snapshot), [snapshot]);
    const finished = battleState.phase === "finished";
    useEffect(() => {
        const music = new BattleMusicController();
        const track = finished ? VICTORY_MUSIC : ONLINE_BATTLE_MUSIC;
        music.playLoop(track.src, track);
        return () => music.destroy();
    }, [finished]);

    const choices = useOnlineBattleChoices({
        request,
        ownParty: baseSelf,
        battleState,
        onSubmitChoice,
    });

    const { submitted } = choices;
    const view = useMemo(
        () =>
            buildOnlineBattleViewModel({
                battleState,
                request,
                baseSelf,
                baseFoe,
                choices,
                submitted,
            }),
        [battleState, request, baseSelf, baseFoe, choices, submitted]
    );

    const moves = useMemo(
        () =>
            buildDisplayMoves({
                phase: view.phase,
                locked: view.locked,
                pendingTarget: choices.pendingTarget,
                activeMoves: choices.activeMoves,
                generation: ruleset.generation,
                activeSelfMoves: view.activeSelf.moves,
            }),
        [
            view.phase,
            view.locked,
            choices.pendingTarget,
            choices.activeMoves,
            ruleset.generation,
            view.activeSelf.moves,
        ]
    );

    const stageState = useMemo((): BattleRenderState => {
        const canvasPhase =
            view.phase === "targeting" ||
                view.phase === "switching" ||
                view.phase === "finished" ||
                view.phase === "choosing"
                ? view.phase
                : "executing";

        const activeSelfHp =
            view.activeSelf.currentHp;
        const activeSelfMaxHp = view.activeSelf.maxHp;
        const activeFoeHp =
            view.activeFoe.currentHp;
        const activeFoeMaxHp = view.activeFoe.maxHp;

        const level = ruleset.level > 0 ? ruleset.level : 50;

        const resolvedPlayer: BattleCombatant = buildValidatedCombatant({
            base: view.activeSelf,
            fallbackName: selfName,
            level,
            hp: activeSelfHp,
            maxHp: activeSelfMaxHp,
            spriteUrl: view.activeSelf.spriteUrl,
            attack: view.activeSelf.attack,
            defense: view.activeSelf.defense,
            specialAttack: view.activeSelf.specialAttack,
            specialDefense: view.activeSelf.specialDefense,
            speed: view.activeSelf.speed,
        });

        const resolvedEnemy: BattleCombatant = buildValidatedCombatant({
            base: view.activeFoe,
            fallbackName: foeName,
            level,
            hp: activeFoeHp,
            maxHp: activeFoeMaxHp,
            spriteUrl: view.activeFoe.spriteUrl,
            attack: view.activeFoe.attack,
            defense: view.activeFoe.defense,
            specialAttack: view.activeFoe.specialAttack,
            specialDefense: view.activeFoe.specialDefense,
            speed: view.activeFoe.speed,
        });

        const selfIndexes = battleState.playerActiveIndexes;
        const foeIndexes = battleState.enemyActiveIndexes;
        const selfSummary = battleState.playerParty;
        const foeSummary = battleState.enemyParty;
        const selfSecond = selfIndexes[1] ?? -1;
        const foeSecond = foeIndexes[1] ?? -1;

        return {
            width: 800,
            height: 480,
            phase: canvasPhase,
            statusMessage: view.message,
            selectedMoveName: "",
            activePlayerIndex: view.selfIdx >= 0 ? view.selfIdx : 0,
            activeEnemyIndex: view.foeIdx >= 0 ? view.foeIdx : 0,
            player: resolvedPlayer,
            enemy: resolvedEnemy,
            playerSecond: selfSecond >= 0 ? getRenderedCombatant(view.selfParty, selfSummary, selfSecond) : EMPTY_COMBATANT,
            enemySecond: foeSecond >= 0 ? getRenderedCombatant(view.foeParty, foeSummary, foeSecond) : EMPTY_COMBATANT,
            activePlayerSecondIndex: selfSecond,
            activeEnemySecondIndex: foeSecond,
            isDoubles: battleState.isDoubles,
            targetOptions: choices.pendingTarget.targets.map(target => ({
                choice: String(target.choice),
                name: target.label,
                side: target.side,
                partyIndex: target.partyIndex,
            })),
            switchOptions: view.switchOptions,
            canCancelSwitch: view.canCancel,
            moves,
            selectedMoveIndex: battleState.selectedMoveIndex,
            canvasControlsVisible: true,
            moveTargetTypes: [],
            moveTargetTypesSecond: [],
            playerPokeballs: buildPokeballSlots(view.selfParty, selfIndexes),
            enemyPokeballs: buildPokeballSlots(view.foeParty, foeIndexes),
            shake: battleState.shake,
            attackTimer: battleState.attackTimer,
            currentTurn: battleState.currentTurn,
            activeTerrain: battleState.activeTerrain,
            terrainElapsed: battleState.terrainElapsed,
            terrainRemainingTurns: battleState.terrainRemainingTurns,
            activeMoveEffect: battleState.activeMoveEffect,
            introTimer: battleState.introTimer,
            victoryElapsed: battleState.victoryElapsed,
            winnerSide: battleState.winnerSide,
            controlsLocked: view.locked,
        };
    }, [battleState, view, moves, selfName, foeName, ruleset.level, choices.pendingTarget]);

    return (
        <BattleStageView
            hud={battleState}
            room={{ ...room, retry: choices.retryAutomatic }}
            onBack={onReturnToRoom}
            renderState={stageState}
            participants={{
                ownParty: view.selfParty,
                enemyParty: view.foeParty,
                ownName: selfName,
                enemyName: foeName,
            }}
            controls={{
                locked: view.locked,
                onSelectMove: choices.handleMove,
                onSelectTarget: choices.handleTarget,
                onRequestSwitch: () => choices.setManualSwitch(true),
                onSelectSwitch: choices.handleSwitch,
                onCancelSwitch: () => choices.setManualSwitch(false),
            }}
        />
    );
}
