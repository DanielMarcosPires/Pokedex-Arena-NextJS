import type { BattleCombatant } from "@/game/battle/BattleStats";
import type { BattleRuleset } from "@/game/battle/pokemonShowdownSimulator";
import type { OnlineRoomRole, SupabaseRoomConnection } from "@/game/online/supabaseRoom";
import { MAX_TEAM_SIZE } from "./gameCanvasHelpers";

export interface OnlineRoomSession {
    connection: SupabaseRoomConnection;
    code: string;
    role: OnlineRoomRole;
    playerId: string;
    playerName: string;
    ownerId: string;
    ownerName: string;
    opponentId: string | null;
    opponentName: string | null;
    opponentConnected: boolean;
    ownerReady: boolean;
    guestReady: boolean;
    ownerTeam: BattleCombatant[] | null;
    guestTeam: BattleCombatant[] | null;
    settings: BattleRuleset;
}

export interface OnlineBattleSetup {
    ownerParty: BattleCombatant[];
    guestParty: BattleCombatant[];
    ruleset: BattleRuleset;
}

export interface OnlineRoomStateMessage {
    ownerId: string;
    ownerName: string;
    guestName: string | null;
    ownerReady: boolean;
    guestReady: boolean;
    settings: BattleRuleset;
}

export function isBattleRuleset(value: unknown): value is BattleRuleset {
    if (!value || typeof value !== "object") return false;
    const settings = value as Partial<BattleRuleset>;
    return (
        Number.isInteger(settings.generation) &&
        Number(settings.generation) >= 1 &&
        Number(settings.generation) <= 9 &&
        (settings.format === "singles" || settings.format === "doubles") &&
        (settings.level === undefined ||
            (Number.isInteger(settings.level) &&
                Number(settings.level) >= 1 &&
                Number(settings.level) <= 100))
    );
}

export function isOnlineRoomStateMessage(value: unknown): value is OnlineRoomStateMessage {
    if (!value || typeof value !== "object") return false;
    const data = value as Partial<OnlineRoomStateMessage>;
    const settings = data.settings;
    return (
        typeof data.ownerId === "string" &&
        typeof data.ownerName === "string" &&
        (data.guestName === null || typeof data.guestName === "string") &&
        typeof data.ownerReady === "boolean" &&
        typeof data.guestReady === "boolean" &&
        isBattleRuleset(settings)
    );
}

export function isBattleParty(value: unknown): value is BattleCombatant[] {
    if (!Array.isArray(value) || value.length === 0 || value.length > MAX_TEAM_SIZE) {
        return false;
    }

    return value.every((entry: unknown) => {
        if (!entry || typeof entry !== "object") return false;
        const member = entry as Partial<BattleCombatant>;
        return (
            typeof member.name === "string" &&
            typeof member.spriteUrl === "string" &&
            Array.isArray(member.types) &&
            member.types.every((type: unknown) => typeof type === "string") &&
            Array.isArray(member.moves) &&
            member.moves.length <= 4 &&
            member.moves.every(
                (move: unknown) =>
                    !!move &&
                    typeof move === "object" &&
                    "id" in move &&
                    typeof move.id === "string" &&
                    "name" in move &&
                    typeof move.name === "string"
            ) &&
            typeof member.maxHp === "number" &&
            Number.isFinite(member.maxHp) &&
            member.maxHp > 0 &&
            typeof member.currentHp === "number" &&
            Number.isFinite(member.currentHp)
        );
    });
}