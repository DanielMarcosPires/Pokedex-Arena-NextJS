import type {
    BattleCombatant,
    PartySlotSummary,
} from "@/game/battle/BattleStats";
import { MAX_PARTY_SIZE } from "@/game/battle/BattleStats";
import {
    getArenaLayout,
    type BattleSide,
    type RenderedMoveEffect,
} from "@/game/battle/BattleRenderer";
import type { SimulatorRequest } from "@/game/battle/pokemonShowdownSimulator";
import type { CanvasPokeballState } from "@/game/scenes/BattleScene";
import type { Point2D } from "@/game/battle/Moves/MoveEffects";

export interface ChoiceTarget {
    name: string;
    choice: number;
    label: string;
    side: "player" | "enemy";
    partyIndex: number;
}

type RequestedSidePokemon = NonNullable<
    NonNullable<SimulatorRequest["side"]>["pokemon"]
>;

const FOE_TARGET_MOVES = new Set(["normal", "any", "adjacentFoe"]);
const ALLY_TARGET_MOVES = new Set(["any", "adjacentAlly", "adjacentAllyOrSelf"]);

export function normalizeMoveKey(value: string): string {
    return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function getNickname(ident: string): string {
    const separator = ident.indexOf(":");
    return separator >= 0 ? ident.slice(separator + 1).trim() : ident.trim();
}

export function getRequestedMemberIndex(
    requested: RequestedSidePokemon[number],
    party: BattleCombatant[],
    unusedIndexes: Set<number>,
    activeIndexes: number[]
): number | undefined {
    const nickname = getNickname(requested.ident).toLowerCase();
    const species = requested.details.split(",")[0].trim().toLowerCase();
    const matches = [...unusedIndexes].filter((index) => {
        const member = party[index];
        return (
            member.name.toLowerCase() === nickname ||
            (member.species ?? member.name).toLowerCase() === species
        );
    });
    const activeMatch = matches.find((index) => activeIndexes.includes(index));
    const benchMatch = matches.find((index) => !activeIndexes.includes(index));
    return requested.active
        ? (activeMatch ?? matches[0])
        : (benchMatch ?? matches[0]);
}

export function isRequestMemberAvailable(condition: string): boolean {
    const hpValue = Number.parseFloat(condition.split("/")[0]);
    return Number.isFinite(hpValue) && hpValue > 0 && !condition.includes("fnt");
}

export function summaryFallbackAlive(
    partySummary: PartySlotSummary[],
    index: number,
    member: BattleCombatant | undefined
): boolean {
    const summary = partySummary.find((entry) => entry.index === index);
    if (summary) return !summary.fainted;
    return Boolean(member && member.currentHp > 0);
}

export function getTargets(
    moveTarget: string,
    actorSlot: number,
    ownSide: RequestedSidePokemon | undefined,
    ownPartyIndexes: ReadonlyMap<number, number>,
    opponents: PartySlotSummary[],
    opponentActiveIndexes: number[]
): ChoiceTarget[] {
    const targets: ChoiceTarget[] = [];

    if (FOE_TARGET_MOVES.has(moveTarget)) {
        const activeIndexes =
            opponentActiveIndexes.length > 0
                ? opponentActiveIndexes
                : opponents
                      .filter((member) => member.isActive)
                      .map((member) => member.index);

        activeIndexes.forEach((partyIndex, position) => {
            const member = opponents.find((entry) => entry.index === partyIndex);
            if (!member || member.fainted) return;
            targets.push({
                choice: position + 1,
                label: member.name,
                side: "enemy",
                partyIndex,
            });
        });
    }

    if (ALLY_TARGET_MOVES.has(moveTarget)) {
        const activeAllies = (ownSide ?? [])
            .map((member, requestIndex) => ({ member, requestIndex }))
            .filter(({ member }) => member.active);

        activeAllies.forEach(({ member, requestIndex }, slot) => {
            const isActor = slot === actorSlot;
            if (moveTarget === "adjacentAlly" && isActor) return;
            targets.push({
                choice: -(slot + 1),
                label: `${getNickname(member.ident)}${isActor ? " (você)" : ""}`,
                side: "player",
                partyIndex: ownPartyIndexes.get(requestIndex) ?? slot,
            });
        });
    }

    return targets;
}

export function getRenderedCombatant(
    party: BattleCombatant[],
    partySummary: PartySlotSummary[],
    partyIndex: number
): BattleCombatant | undefined {
    const combatant = party[partyIndex];
    if (!combatant) return undefined;
    const summary = partySummary.find((member) => member.index === partyIndex);
    if (!summary) return combatant;
    return {
        ...combatant,
        currentHp: summary.currentHp,
        maxHp: summary.maxHp,
        status: summary.status,
    };
}

export function getPokeballSlots(
    party: PartySlotSummary[],
    activeIndexes: number[]
): CanvasPokeballState[] {
    return Array.from({ length: MAX_PARTY_SIZE }, (_, index) => {
        const member = party.find((entry) => entry.index === index);
        if (!member) return "empty";
        if (member.fainted) return "fainted";
        return activeIndexes.includes(index) ? "active" : "available";
    });
}

export function swapSideTimers(
    timers: Record<BattleSide, [number, number]>
): Record<BattleSide, [number, number]> {
    return { player: timers.enemy, enemy: timers.player };
}

export function remapMoveEffect(
    effect: RenderedMoveEffect | null
): RenderedMoveEffect | null {
    if (!effect) return null;

    const layout = getArenaLayout(800, 480);
    const hostPlayerPositions: Point2D[] = [
        layout.playerPos,
        { x: 800 * 0.39, y: layout.playerPos.y - 20 },
    ];
    const hostEnemyPositions: Point2D[] = [
        layout.enemyPos,
        { x: 800 * 0.62, y: layout.enemyPos.y + 42 },
    ];
    const mirroredPairs: Array<{ from: Point2D; to: Point2D }> = [
        ...hostPlayerPositions.map((from, index) => ({
            from,
            to: hostEnemyPositions[index]!,
        })),
        ...hostEnemyPositions.map((from, index) => ({
            from,
            to: hostPlayerPositions[index]!,
        })),
    ];

    const remapPoint = (point: Point2D): Point2D => {
        let bestPair = mirroredPairs[0]!;
        let bestDistance = Number.POSITIVE_INFINITY;

        for (const pair of mirroredPairs) {
            const distance =
                (point.x - pair.from.x) ** 2 + (point.y - pair.from.y) ** 2;
            if (distance < bestDistance) {
                bestDistance = distance;
                bestPair = pair;
            }
        }

        return { ...bestPair.to };
    };

    return {
        ...effect,
        from: remapPoint(effect.from),
        to: remapPoint(effect.to),
    };
}

export function getHpBarColor(currentHp: number, maxHp: number): string {
    const safeMax = Math.max(1, maxHp);
    const ratio = Math.max(0, Math.min(1, currentHp / safeMax));
    if (ratio > 0.5) return "bg-emerald-500";
    if (ratio > 0.2) return "bg-amber-400";
    return "bg-rose-500";
}