import { cloneParty, type BattleCombatant } from "../battle/BattleStats";
import { KANTO_TOWER_FLOORS } from "./kantoTowerData";
import type {
    PlayerTowerState,
    TowerFloor,
    TowerRunState,
    WildEncounterEntry,
} from "./towerTypes";

const MAX_PARTY_SIZE = 6;

export function createKantoTowerRun(p1Name = "Jogador 1", p2Name = "Jogador 2"): TowerRunState {
    const firstFloorId = KANTO_TOWER_FLOORS[0].id;

    const createPlayerState = (playerId: "p1" | "p2", name: string): PlayerTowerState => ({
        playerId,
        name,
        starterSpeciesId: null,
        currentFloorId: firstFloorId,
        unlockedFloorIds: [firstFloorId],
        completedFloorIds: [],
        wildEncountersUsedByFloor: {},
        pokeballs: 5,
        party: [],
        pcBox: [],
    });

    return {
        region: "kanto",
        floors: KANTO_TOWER_FLOORS,
        players: {
            p1: createPlayerState("p1", p1Name),
            p2: createPlayerState("p2", p2Name),
        },
        latestSnapshots: {},
        championPlayerId: null,
    };
}

export function selectExclusiveStarter(
    run: TowerRunState,
    playerId: "p1" | "p2",
    speciesId: number,
    starterCombatant: BattleCombatant
): { ok: boolean; reason?: string } {
    const otherId = playerId === "p1" ? "p2" : "p1";
    const otherStarter = run.players[otherId].starterSpeciesId;

    if (otherStarter === speciesId) {
        return { ok: false, reason: "Esse inicial já foi escolhido pelo outro jogador!" };
    }

    const player = run.players[playerId];
    player.starterSpeciesId = speciesId;
    player.party = [starterCombatant];
    savePlayerSnapshot(run, playerId);

    return { ok: true };
}

export function moveToUnlockedFloor(
    run: TowerRunState,
    playerId: "p1" | "p2",
    targetFloorId: string
): { ok: boolean; reason?: string } {
    const player = run.players[playerId];
    if (!player.unlockedFloorIds.includes(targetFloorId)) {
        return { ok: false, reason: "Esse andar ainda não foi explorado/liberado." };
    }

    player.currentFloorId = targetFloorId;
    return { ok: true };
}

export function completeCurrentFloor(
    run: TowerRunState,
    playerId: "p1" | "p2"
): TowerFloor | null {
    const player = run.players[playerId];
    const currentIndex = run.floors.findIndex((f) => f.id === player.currentFloorId);
    if (currentIndex === -1) return null;

    const currentFloor = run.floors[currentIndex];
    if (!player.completedFloorIds.includes(currentFloor.id)) {
        player.completedFloorIds.push(currentFloor.id);
        player.pokeballs += currentFloor.rewardPokeballs ?? 0;
    }

    savePlayerSnapshot(run, playerId);

    const nextFloor = run.floors[currentIndex + 1] ?? null;
    if (nextFloor) {
        if (!player.unlockedFloorIds.includes(nextFloor.id)) {
            player.unlockedFloorIds.push(nextFloor.id);
        }
        player.currentFloorId = nextFloor.id;
    }

    return nextFloor;
}

export function rollWildEncounter(
    run: TowerRunState,
    playerId: "p1" | "p2"
): { encounter: WildEncounterEntry | null; remaining: number } {
    const player = run.players[playerId];
    const floor = run.floors.find((f) => f.id === player.currentFloorId);
    if (!floor?.wildPool?.length) return { encounter: null, remaining: 0 };

    const max = floor.maxWildEncounters ?? 3;
    const used = player.wildEncountersUsedByFloor[floor.id] ?? 0;
    if (used >= max) return { encounter: null, remaining: 0 };

    const totalWeight = floor.wildPool.reduce((acc, item) => acc + item.weight, 0);
    let roll = Math.random() * totalWeight;
    let chosen = floor.wildPool[0];

    for (const entry of floor.wildPool) {
        roll -= entry.weight;
        if (roll <= 0) {
            chosen = entry;
            break;
        }
    }

    player.wildEncountersUsedByFloor[floor.id] = used + 1;
    return { encounter: chosen, remaining: max - (used + 1) };
}

export function attemptWildCapture(
    run: TowerRunState,
    playerId: "p1" | "p2",
    wildCombatant: BattleCombatant,
    entry: WildEncounterEntry
): { status: "captured-party" | "captured-pc" | "fled" | "broke-free" | "no-pokeballs" } {
    const player = run.players[playerId];
    if (player.pokeballs <= 0) return { status: "no-pokeballs" };

    player.pokeballs -= 1;

    const hpFactor = 1 - (wildCombatant.currentHp / Math.max(1, wildCombatant.maxHp)) * 0.65;
    const catchChance = Math.min(0.95, entry.baseCatchRate * (0.6 + hpFactor));

    if (Math.random() <= catchChance) {
        if (player.party.length < MAX_PARTY_SIZE) {
            player.party.push(wildCombatant);
            savePlayerSnapshot(run, playerId);
            return { status: "captured-party" };
        }

        player.pcBox.push(wildCombatant);
        return { status: "captured-pc" };
    }

    const fleeChance = Math.min(0.85, entry.baseFleeRate + (1 - hpFactor) * 0.15);
    if (Math.random() <= fleeChance) {
        return { status: "fled" };
    }

    return { status: "broke-free" };
}

export function swapPartyAndPc(
    run: TowerRunState,
    playerId: "p1" | "p2",
    partyIndex: number,
    pcIndex: number
): boolean {
    const player = run.players[playerId];
    if (!player.party[partyIndex] || !player.pcBox[pcIndex]) return false;

    const fromParty = player.party[partyIndex];
    player.party[partyIndex] = player.pcBox[pcIndex];
    player.pcBox[pcIndex] = fromParty;
    savePlayerSnapshot(run, playerId);
    return true;
}

export function savePlayerSnapshot(run: TowerRunState, playerId: "p1" | "p2"): void {
    const player = run.players[playerId];
    const floorOrder =
        run.floors.find((f) => f.id === player.currentFloorId)?.order ?? 1;

    run.latestSnapshots[playerId] = {
        playerId,
        capturedAtFloorOrder: floorOrder,
        party: cloneParty(player.party),
    };
}