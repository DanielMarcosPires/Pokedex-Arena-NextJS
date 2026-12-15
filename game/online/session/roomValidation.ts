import type { BattleCombatant } from "@/game/battle/BattleStats";
import type { BattleFormat, BattleRuleset } from "@/game/battle/pokemonShowdownSimulator";
import type { OnlineRoomRole } from "../protocol/roomTypes";
import type { SupabaseRoomConnection } from "../connection/SupabaseRoomConnection";

const MAX_VALIDATION_TEAM_SIZE = 6;

export type OpponentPresence =
    | { connected: false }
    | {
          connected: true;
          id: string;
          name: string;
      };

export type ParticipantReadiness =
    | { ready: false }
    | {
          ready: true;
          team: BattleCombatant[];
      };

export interface ActiveOnlineRoomSession {
    status: "connected";
    connection: SupabaseRoomConnection;
    code: string;
    role: OnlineRoomRole;
    playerId: string;
    playerName: string;
    ownerId: string;
    ownerName: string;
    opponent: OpponentPresence;
    ownerState: ParticipantReadiness;
    guestState: ParticipantReadiness;
    settings: BattleRuleset;
}

export interface IdleOnlineRoomSession {
    status: "idle";
}

export type OnlineRoomSession = IdleOnlineRoomSession | ActiveOnlineRoomSession;

export type OnlineBattleSetupState =
    | { active: false }
    | {
          active: true;
          battleId: number;
          ownerParty: BattleCombatant[];
          guestParty: BattleCombatant[];
          ruleset: BattleRuleset;
      };

export interface OnlineBattleSetup {
    ownerParty: BattleCombatant[];
    guestParty: BattleCombatant[];
    ruleset: BattleRuleset;
}

export interface OnlineRoomStateMessage {
    ownerId: string;
    ownerName: string;
    guestName: string;
    ownerReady: boolean;
    guestReady: boolean;
    settings: BattleRuleset;
}

export interface BattlePayloadEntry {
    phase: string;
    statusMessage: string;
    playerHp: number;
    enemyHp: number;
    winnerSide: string;
}

export function getMinimumTeamSizeForFormat(format: BattleFormat): number {
    return format === "doubles" ? 2 : 1;
}

export function isActiveRoomSession(
    session: OnlineRoomSession
): session is ActiveOnlineRoomSession {
    return session.status === "connected";
}

export function isBattleRuleset(ruleset: BattleRuleset): boolean {
    return (
        ruleset != null &&
        typeof ruleset === "object" &&
        Number.isInteger(ruleset.generation) &&
        ruleset.generation >= 1 &&
        ruleset.generation <= 9 &&
        (ruleset.format === "singles" || ruleset.format === "doubles") &&
        Number.isInteger(ruleset.level) &&
        ruleset.level >= 1 &&
        ruleset.level <= 100
    );
}

export function isOnlineRoomStateMessage(message: OnlineRoomStateMessage): boolean {
    return (
        typeof message.ownerId === "string" &&
        message.ownerId.trim().length > 0 &&
        typeof message.ownerName === "string" &&
        typeof message.guestName === "string" &&
        typeof message.ownerReady === "boolean" &&
        typeof message.guestReady === "boolean" &&
        isBattleRuleset(message.settings)
    );
}

export function isBattleParty(party: BattleCombatant[]): boolean {
    if (
        !Array.isArray(party) ||
        party.length === 0 ||
        party.length > MAX_VALIDATION_TEAM_SIZE
    ) {
        return false;
    }

    return party.every((member: BattleCombatant) => {
        return (
            member != null &&
            typeof member === "object" &&
            typeof member.name === "string" &&
            member.name.trim().length > 0 &&
            typeof member.spriteUrl === "string" &&
            Array.isArray(member.types) &&
            member.types.length >= 1 &&
            member.types.every((pokeType: string) => typeof pokeType === "string") &&
            Array.isArray(member.moves) &&
            member.moves.length <= 4 &&
            member.moves.every(
                (move) =>
                    move != null &&
                    typeof move === "object" &&
                    typeof move.id === "string" &&
                    typeof move.name === "string"
            ) &&
            typeof member.maxHp === "number" &&
            Number.isFinite(member.maxHp) &&
            member.maxHp > 0 &&
            typeof member.currentHp === "number" &&
            Number.isFinite(member.currentHp) &&
            member.currentHp >= 0 &&
            member.currentHp <= member.maxHp
        );
    });
}

export function isValidBattleSetup(setup: OnlineBattleSetup): boolean {
    if (!isBattleRuleset(setup.ruleset)) {
        return false;
    }
    if (!isBattleParty(setup.ownerParty) || !isBattleParty(setup.guestParty)) {
        return false;
    }
    const minSize = getMinimumTeamSizeForFormat(setup.ruleset.format);
    return setup.ownerParty.length >= minSize && setup.guestParty.length >= minSize;
}

export function canStartOnlineBattle(session: OnlineRoomSession): boolean {
    if (!isActiveRoomSession(session)) return false;
    if (session.role !== "owner") return false;
    if (!session.opponent.connected) return false;
    if (!session.ownerState.ready || !session.guestState.ready) return false;

    const minSize = getMinimumTeamSizeForFormat(session.settings.format);
    return (
        session.ownerState.team.length >= minSize &&
        session.guestState.team.length >= minSize
    );
}
export function resetBothReadyStates(room: ActiveOnlineRoomSession): ActiveOnlineRoomSession {
    return { ...room, ownerState: { ready: false }, guestState: { ready: false } };
}
