
import type { BattleCombatant } from "../battle/BattleStats";

export type RegionId = "kanto" | "johto" | "hoenn";

export type TowerFloorType =
    | "starter-draft"
    | "route"
    | "gym"
    | "rival-encounter"
    | "elite-four"
    | "champion-finale";

export interface WildEncounterEntry {
    speciesId: number;
    name: string;
    minLevel: number;
    maxLevel: number;
    weight: number;
    baseCatchRate: number; // 0.1 a 1.0
    baseFleeRate: number;  // 0.05 a 0.6
}

export interface NpcTrainerSpec {
    id: string;
    name: string;
    title: string;
    aiTier: "basic" | "tactical" | "boss";
    teamSpeciesIds: number[];
    level: number;
}

export interface TowerFloor {
    id: string;
    order: number;
    region: RegionId;
    name: string;
    type: TowerFloorType;
    description: string;
    maxWildEncounters?: number;
    wildPool?: WildEncounterEntry[];
    npcTrainers?: NpcTrainerSpec[];
    rewardPokeballs?: number;
}

export interface PlayerTowerSnapshot {
    playerId: "p1" | "p2";
    capturedAtFloorOrder: number;
    party: BattleCombatant[];
}

export interface PlayerTowerState {
    playerId: "p1" | "p2";
    name: string;
    starterSpeciesId: number | null;
    currentFloorId: string;
    unlockedFloorIds: string[];
    completedFloorIds: string[];
    wildEncountersUsedByFloor: Record<string, number>;
    pokeballs: number;
    party: BattleCombatant[];
    pcBox: BattleCombatant[];
}

export interface TowerRunState {
    region: RegionId;
    floors: TowerFloor[];
    players: Record<"p1" | "p2", PlayerTowerState>;
    latestSnapshots: Partial<Record<"p1" | "p2", PlayerTowerSnapshot>>;
    championPlayerId: "p1" | "p2" | null;
}
