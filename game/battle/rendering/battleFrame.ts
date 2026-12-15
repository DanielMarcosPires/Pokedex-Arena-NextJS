import type { Engine } from "../../engine/core/Engine";
import type { AssetLoader } from "../../engine/graphics/AssetLoader";
import type { BattleCombatant } from "../BattleStats";
import { toFrontSpriteUrl } from "../spriteUtils";
import { getLeaderArtworkSrc, INTRO_VIGNETTE_DURATION } from "../../scenes/battle/state/types";
import { renderBattleVignette } from "../BattleIntroVignette";
import { renderBattleVictoryVignette } from "../BattleVictoryVignette";
import { renderBattleScene, type BattleRenderState, type BattleSwitchOption } from "./BattleRenderer";

export interface BattleStageParticipants {
    ownParty: BattleCombatant[];
    enemyParty: BattleCombatant[];
    ownName: string;
    enemyName: string;
}

export function buildSwitchOptions(
    party: readonly BattleCombatant[],
    active: ReadonlySet<number>,
    available: ReadonlyMap<number, number>
): BattleSwitchOption[] {
    return party.map((member, partyIndex) => ({
        partyIndex,
        name: member.name,
        hp: Math.max(0, member.currentHp),
        maxHp: member.maxHp,
        fainted: member.currentHp <= 0,
        active: active.has(partyIndex),
        disabled: !available.has(partyIndex),
    }));
}

export function buildSpriteEntries({ ownParty, enemyParty }: BattleStageParticipants) {
    const entries: { key: string; src: string; crossOrigin: string }[] = [];
    function add(key: string, src: string) {
        if (src.trim()) entries.push({ key, src: src.trim(), crossOrigin: "anonymous" });
    }
    ownParty.forEach((member, index) => add("player_" + index, member.spriteUrl));
    enemyParty.forEach((member, index) => add("enemy_" + index, toFrontSpriteUrl(member.spriteUrl)));
    if (ownParty[0]) add("vignette_player_leader", getLeaderArtworkSrc(ownParty[0]));
    if (enemyParty[0]) add("vignette_enemy_leader", toFrontSpriteUrl(getLeaderArtworkSrc(enemyParty[0])));
    return entries;
}

// The field is already oriented for the current player. Room roles have no
// effect on artwork, controls, animation layers or the victory screen.
export function renderBattleFrame(
    ctx: CanvasRenderingContext2D,
    engine: Engine,
    assets: AssetLoader,
    state: BattleRenderState,
    participants: BattleStageParticipants,
) {
    const { width, height, winnerSide } = state;
    const { ownParty, enemyParty, ownName, enemyName } = participants;
    renderBattleScene(ctx, engine, assets, state, state.playerPokeballs, state.enemyPokeballs);

    if (state.introTimer > 0) {
        renderBattleVignette(ctx, assets, {
            width, height,
            elapsed: INTRO_VIGNETTE_DURATION - state.introTimer,
            duration: INTRO_VIGNETTE_DURATION,
            playerLeader: ownParty[0] ?? state.player,
            enemyLeader: enemyParty[0] ?? state.enemy,
            playerLabel: ownName,
            enemyLabel: enemyName,
        });
    }

    if (state.phase !== "finished" || winnerSide === "none") return;
    const playerWon = winnerSide === "player";
    const party = playerWon ? ownParty : enemyParty;
    const activeIndex = playerWon ? state.activePlayerIndex : state.activeEnemyIndex;
    const featured = party[activeIndex]?.currentHp > 0
        ? activeIndex
        : Math.max(0, party.findIndex(member => member.currentHp > 0));
    renderBattleVictoryVignette(ctx, assets, {
        width, height, winnerSide,
        elapsed: state.victoryElapsed,
        winnerLabel: playerWon ? ownName : enemyName,
        featuredPokemon: party[featured] ?? (playerWon ? state.player : state.enemy),
        primaryImageKey: playerWon ? "vignette_player_leader" : "vignette_enemy_leader",
        fallbackImageKey: (playerWon ? "player_" : "enemy_") + featured,
    });
}
