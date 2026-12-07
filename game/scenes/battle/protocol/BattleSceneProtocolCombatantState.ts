import { BattleSceneCore } from "../../battle-scene/BattleSceneCore";
import { createInitialStatStages, type BattleCombatant } from "../../../battle/BattleStats";
import { toMoveId } from "../../../battle/pokemonShowdownSimulator";
import type { BattleSide } from "../../../battle/BattleRenderer";

type CombatantStatusValue = BattleCombatant["status"];
type StatStageKey = keyof BattleCombatant["statStages"];

const STATUS_CODE_MAP: Record<string, CombatantStatusValue> = {
    psn: "poison",
    tox: "bad-poison",
    slp: "sleep",
    brn: "burn",
    par: "paralysis",
    frz: "freeze",
};

const STAT_CODE_MAP: Record<string, StatStageKey> = {
    atk: "attack",
    def: "defense",
    spa: "specialAttack",
    spd: "specialDefense",
    spe: "speed",
};

function readFiniteNum(value: unknown, fallback: number): number {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function readNonEmptyStr(value: unknown, fallback: string): string {
    if (typeof value !== "string") {
        return fallback;
    }
    const clean = value.trim();
    return clean.length > 0 ? clean : fallback;
}

function resolveStatusFromCode(statusCode: string): CombatantStatusValue {
    const trimmed = readNonEmptyStr(statusCode, "");
    if (trimmed.length === 0) return "none";
    if (Object.prototype.hasOwnProperty.call(STATUS_CODE_MAP, trimmed)) {
        return STATUS_CODE_MAP[trimmed];
    }
    return "none";
}

function resolveStatFromCode(statCode: string): StatStageKey | "" {
    const trimmed = readNonEmptyStr(statCode, "");
    if (trimmed.length === 0) return "";
    if (Object.prototype.hasOwnProperty.call(STAT_CODE_MAP, trimmed)) {
        return STAT_CODE_MAP[trimmed];
    }
    return "";
}

function resolveMemberSpecies(member: BattleCombatant): string {
    const speciesTrimmed = readNonEmptyStr(member.species, "");
    return speciesTrimmed.length > 0 ? speciesTrimmed : readNonEmptyStr(member.name, "");
}

function containsNumber(list: readonly number[], target: number): boolean {
    for (let i = 0; i < list.length; i += 1) {
        if (list[i] === target) {
            return true;
        }
    }
    return false;
}

export abstract class BattleSceneProtocolCombatantState extends BattleSceneCore {
    protected updateActivePokemon(
        actor: string,
        details: string,
        condition: string
    ): void {
        const side = this.getSideFromActor(actor);
        const slot = this.getActorSlot(actor);
        const party = this.getPartyBySide(side);
        const index = this.findPartyIndex(actor, details, party, true);
        if (index < 0 || index >= party.length) return;

        if (side === "player") {
            if (slot === 1) {
                this.activePlayerSecondIndex = index;
            } else {
                this.activePlayerIndex = index;
            }
            if (slot >= 0 && slot < this.forceSwitchSlots.length) {
                this.forceSwitchSlots[slot] = false;
            }

            if (slot < this.pendingChoices.length) {
                this.pendingChoices[slot] = "";
            }

            this.updateRequestedMoves(slot);
        } else if (slot === 1) {
            this.activeEnemySecondIndex = index;
        } else {
            this.activeEnemyIndex = index;
        }

        const member = party[index];
        if (readNonEmptyStr(condition, "").length > 0) {
            this.updateCondition(member, condition);
        }
    }

    protected applySubmittedSwitches(): void {
        const switches = this.pendingPlayerSwitches;
        if (switches.length === 0) return;

        for (let i = 0; i < switches.length; i += 1) {
            const item = switches[i];
            if (item.slot === 1) {
                this.activePlayerSecondIndex = item.partyIndex;
            } else {
                this.activePlayerIndex = item.partyIndex;
            }
            if (item.slot >= 0 && item.slot < this.forceSwitchSlots.length) {
                this.forceSwitchSlots[item.slot] = false;
            }
        }
        this.pendingChoices = [];
    }

    protected updatePokemonCondition(actor: string, condition: string): void {
        const party = this.getPartyBySide(this.getSideFromActor(actor));
        const index = this.findPartyIndex(actor, "", party, false);
        if (index < 0 || index >= party.length) return;

        this.updateCondition(party[index], condition);
    }

    protected updateCondition(member: BattleCombatant, condition: string): void {
        const trimmed = readNonEmptyStr(condition, "");
        const hpMatch = trimmed.match(/(\d+)\/(\d+)/);
        const isFaintedCondition = trimmed.indexOf("fnt") >= 0;

        if (hpMatch !== null) {
            member.currentHp = Math.max(0, readFiniteNum(Number(hpMatch[1]), 0));
            member.maxHp = Math.max(1, readFiniteNum(Number(hpMatch[2]), 1));
        } else if (isFaintedCondition || trimmed.indexOf("0") === 0) {
            member.currentHp = 0;
        }

        const parts = trimmed.split(/\s+/);
        const statusCode = parts.length > 1 ? parts[1] : "";
        this.setMemberStatus(member, statusCode);
    }

    protected setPokemonStatus(actor: string, statusCode: string): void {
        const party = this.getPartyBySide(this.getSideFromActor(actor));
        const index = this.findPartyIndex(actor, "", party, false);
        if (index >= 0 && index < party.length) {
            this.setMemberStatus(party[index], statusCode);
        }
    }

    protected setMemberStatus(member: BattleCombatant, statusCode: string): void {
        member.status = resolveStatusFromCode(statusCode);
    }

    protected applySimulatorBoost(
        actor: string,
        statCode: string,
        amount: number,
        reverse: boolean
    ): void {
        const party = this.getPartyBySide(this.getSideFromActor(actor));
        const index = this.findPartyIndex(actor, "", party, false);
        if (index < 0 || index >= party.length) return;

        const stat = resolveStatFromCode(statCode);
        if (stat === "") return;

        const member = party[index];
        const direction = reverse ? -1 : 1;
        const current = readFiniteNum(member.statStages[stat], 0);
        const safeAmount = readFiniteNum(amount, 0);
        const nextStage = Math.max(-6, Math.min(6, current + safeAmount * direction));

        member.statStages = {
            ...createInitialStatStages(),
            ...member.statStages,
            [stat]: nextStage,
        };
    }

    private getSlotActiveIndex(isPlayerSide: boolean, slot: 0 | 1): number {
        if (isPlayerSide) {
            const raw = slot === 1 ? this.activePlayerSecondIndex : this.activePlayerIndex;
            return readFiniteNum(raw, -1);
        }
        const raw = slot === 1 ? this.activeEnemySecondIndex : this.activeEnemyIndex;
        return readFiniteNum(raw, -1);
    }

    protected findPartyIndex(
        actor: string,
        details: string,
        party: BattleCombatant[],
        preferBench: boolean
    ): number {
        const safeActor = readNonEmptyStr(actor, "");
        const colonIndex = safeActor.indexOf(":");
        const nickname =
            colonIndex >= 0
                ? safeActor.slice(colonIndex + 1).trim()
                : safeActor;
        const detailsFirstPart = readNonEmptyStr(details, "").split(",")[0].trim();
        const nicknameId = toMoveId(nickname);
        const speciesId = toMoveId(detailsFirstPart);

        const nameMatches: number[] = [];
        const speciesMatches: number[] = [];
        for (let index = 0; index < party.length; index += 1) {
            const member = party[index];
            const matchesName = toMoveId(readNonEmptyStr(member.name, "")) === nicknameId;
            const matchesSpecies =
                speciesId.length > 0 &&
                toMoveId(resolveMemberSpecies(member)) === speciesId;
            if (nicknameId && matchesName) nameMatches.push(index);
            if (matchesSpecies) speciesMatches.push(index);
        }

        const matchingIndexes = nameMatches.length ? nameMatches : speciesMatches;
        if (matchingIndexes.length === 0) return -1;
        if (matchingIndexes.length === 1) return matchingIndexes[0];

        const isPlayerSide = party === this.playerParty;
        const slot = this.getActorSlot(safeActor);
        const activeIndexes = isPlayerSide
            ? this.activePlayerIndexes
            : this.activeEnemyIndexes;
        const otherSlotActiveIndex = this.getSlotActiveIndex(
            isPlayerSide,
            slot === 1 ? 0 : 1
        );

        if (preferBench) {
            for (let i = 0; i < matchingIndexes.length; i += 1) {
                const idx = matchingIndexes[i];
                if (
                    idx === slot &&
                    idx !== otherSlotActiveIndex &&
                    !containsNumber(activeIndexes, idx) &&
                    idx >= 0 &&
                    idx < party.length &&
                    readFiniteNum(party[idx].currentHp, 0) > 0
                ) {
                    return idx;
                }
            }
            for (let i = 0; i < matchingIndexes.length; i += 1) {
                const idx = matchingIndexes[i];
                if (
                    idx !== otherSlotActiveIndex &&
                    !containsNumber(activeIndexes, idx) &&
                    idx >= 0 &&
                    idx < party.length &&
                    readFiniteNum(party[idx].currentHp, 0) > 0
                ) {
                    return idx;
                }
            }
            for (let i = 0; i < matchingIndexes.length; i += 1) {
                const idx = matchingIndexes[i];
                if (!containsNumber(activeIndexes, idx)) {
                    return idx;
                }
            }
            return matchingIndexes[0];
        }

        const slotActiveIndex = this.getSlotActiveIndex(isPlayerSide, slot);
        if (slotActiveIndex >= 0 && containsNumber(matchingIndexes, slotActiveIndex)) {
            return slotActiveIndex;
        }

        for (let i = 0; i < matchingIndexes.length; i += 1) {
            const idx = matchingIndexes[i];
            if (
                idx !== otherSlotActiveIndex &&
                idx >= 0 &&
                idx < party.length &&
                readFiniteNum(party[idx].currentHp, 0) > 0
            ) {
                return idx;
            }
        }

        return matchingIndexes[0];
    }

    protected getSideFromActor(actor: string): BattleSide {
        return readNonEmptyStr(actor, "").indexOf("p1") === 0 ? "player" : "enemy";
    }

    protected getActorSlot(actor: string): 0 | 1 {
        return /^[p][12]b/.test(readNonEmptyStr(actor, "")) ? 1 : 0;
    }

    protected getPartyBySide(side: BattleSide): BattleCombatant[] {
        return side === "player" ? this.playerParty : this.enemyParty;
    }
}