import type { BattleCombatant } from "@/game/battle/BattleStats";

export type { ConvertedCombatant } from "./combatantMoveMapper";
export { applyChosenMovesToCombatant, toMoveSlug } from "./combatantMoveMapper";
export {
    MAX_TEAM_SIZE,
    type HudPartyMemberLike,
    areAllFainted,
    buildPartyPokeballSlots,
    buildPlayerSwitchMembers,
} from "./partyStateAdapters";

export interface TowerBattleOverride {
    title: string;
    playerId: "p1" | "p2";
    playerParty: BattleCombatant[];
    enemyParty: BattleCombatant[];
    onVictory: (updatedPlayerParty: BattleCombatant[], didWin: boolean) => void;
}

export type TowerBattleState =
    | { active: false }
    | {
          active: true;
          override: TowerBattleOverride;
      };