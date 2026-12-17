import { toBattleCombatant } from "@/game/battle/BattleAdapter";
import type { BattleCombatant } from "@/game/battle/BattleStats";
import type { BattleRuleset } from "@/game/battle/pokemonShowdownSimulator";
import type { PokemonMoveOption } from "../../team-builder/PokemonActionModal";
import type { SelectablePokemon } from "../../team-builder/PartySlotsPreview";
import {
    applyChosenMovesToCombatant,
    type TowerBattleOverride,
} from "../gameCanvasHelpers";
import type { OnlineBattleSetup } from "../onlineRoomValidation";

export interface ResolvedBattleParties {
    playerParty: BattleCombatant[];
    enemyParty: BattleCombatant[];
    ruleset: BattleRuleset;
}

export interface ResolveBattlePartiesParams {
    onlineBattleSetup: OnlineBattleSetup;
    towerBattle: TowerBattleOverride;
    playerTeam: SelectablePokemon[];
    enemyTeam: SelectablePokemon[];
    playerMovesBySlot: PokemonMoveOption[][];
    enemyMovesBySlot: PokemonMoveOption[][];
    fallbackRuleset: BattleRuleset;
}

function hasOnlineBattleSetup(setup: OnlineBattleSetup): boolean {
    return setup.ownerParty.length > 0 || setup.guestParty.length > 0;
}

function hasTowerBattleOverride(towerBattle: TowerBattleOverride): boolean {
    return (
        towerBattle.playerParty.length > 0 ||
        towerBattle.enemyParty.length > 0 ||
        towerBattle.title.trim().length > 0
    );
}

function getMovesForSlot(
    movesBySlot: PokemonMoveOption[][],
    slotIndex: number
): PokemonMoveOption[] {
    if (slotIndex < 0 || slotIndex >= movesBySlot.length) {
        return [];
    }
    return movesBySlot[slotIndex];
}

async function resolveSideParty(
    team: SelectablePokemon[],
    movesBySlot: PokemonMoveOption[][],
    side: "player" | "enemy"
): Promise<BattleCombatant[]> {
    const resolved: BattleCombatant[] = [];

    for (let idx = 0; idx < team.length; idx += 1) {
        const poke = team[idx];

        const baseCombatant = await toBattleCombatant(poke, side);

        const chosenMoves = getMovesForSlot(movesBySlot, idx);

        const finalCombatant = applyChosenMovesToCombatant(
            baseCombatant,
            chosenMoves
        );

        console.group(`[Battle Debug] ${side} - ${poke.name}`);

        console.log("1. Golpes originais:", poke.moves);
        console.log("2. Golpes convertidos:", baseCombatant.moves);
        console.log("3. Golpes escolhidos:", chosenMoves);
        console.log("4. Golpes finais:", finalCombatant.moves);

        console.groupEnd();

        resolved.push(finalCombatant);
    }

    return resolved;
}

export async function resolveBattleParties(
    params: ResolveBattlePartiesParams
): Promise<ResolvedBattleParties> {
    if (hasOnlineBattleSetup(params.onlineBattleSetup)) {
        return {
            playerParty: params.onlineBattleSetup.ownerParty,
            enemyParty: params.onlineBattleSetup.guestParty,
            ruleset: params.onlineBattleSetup.ruleset,
        };
    }

    if (hasTowerBattleOverride(params.towerBattle)) {
        return {
            playerParty: params.towerBattle.playerParty,
            enemyParty: params.towerBattle.enemyParty,
            ruleset: params.fallbackRuleset,
        };
    }

    const [playerParty, enemyParty] = await Promise.all([
        resolveSideParty(params.playerTeam, params.playerMovesBySlot, "player"),
        resolveSideParty(params.enemyTeam, params.enemyMovesBySlot, "enemy"),
    ]);

    return {
        playerParty,
        enemyParty,
        ruleset: params.fallbackRuleset,
    };
}