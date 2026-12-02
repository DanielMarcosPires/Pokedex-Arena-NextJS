import { BattleSceneCore } from "./BattleSceneCore";
import { createInitialStatStages, type BattleCombatant } from "../../battle/BattleStats";
import { toMoveId } from "../../battle/pokemonShowdownSimulator";
import type { BattleSide } from "../../battle/BattleRenderer";

const STATUS_CODE_MAP: Record<string, NonNullable<BattleCombatant["status"]>> = {
    psn: "poison",
    tox: "bad-poison",
    slp: "sleep",
    brn: "burn",
    par: "paralysis",
    frz: "freeze",
};

const STAT_CODE_MAP: Record<string, keyof NonNullable<BattleCombatant["statStages"]>> = {
    atk: "attack",
    def: "defense",
    spa: "specialAttack",
    spd: "specialDefense",
    spe: "speed",
};

export abstract class BattleSceneProtocolCombatantState extends BattleSceneCore {
    protected updateActivePokemon(actor: string, details?: string, condition?: string): void {
        const side = this.getSideFromActor(actor);
        const slot = this.getActorSlot(actor);
        const party = this.getPartyBySide(side);
        const index = this.findPartyIndex(actor, details, party, { preferBench: true });
        if (index < 0) return;

        if (side === "player") {
            if (slot === 1) this.activePlayerSecondIndex = index;
            else this.activePlayerIndex = index;

            this.pendingChoices = this.pendingChoices.map((choice, choiceSlot) => {
                const match = /^switch (\d+)$/.exec(choice ?? "");
                const switchedPartyIndex = match ? Number(match[1]) - 1 : -1;
                if (choiceSlot === slot || switchedPartyIndex === index) {
                    return null;
                }
                return choice;
            });

            this.updateRequestedMoves(slot);
        } else if (slot === 1) {
            this.activeEnemySecondIndex = index;
        } else {
            this.activeEnemyIndex = index;
        }

        const member = party[index];
        if (condition && member) {
            this.updateCondition(member, condition);
        }
    }

    protected applySubmittedSwitches(): void {
        if (this.pendingPlayerSwitches.length === 0) return;
        this.pendingPlayerSwitches.forEach(({ slot, partyIndex }) => {
            if (slot === 1) this.activePlayerSecondIndex = partyIndex;
            else this.activePlayerIndex = partyIndex;
        });
        this.pendingChoices = [];
    }

    protected updatePokemonCondition(actor: string, condition: string): void {
        const party = this.getPartyBySide(this.getSideFromActor(actor));
        const index = this.findPartyIndex(actor, undefined, party, { preferBench: false });
        const targetMember = index >= 0 ? party[index] : undefined;
        if (!targetMember) return;

        this.updateCondition(targetMember, condition);
    }

    protected updateCondition(member: BattleCombatant, condition: string): void {
        const hpMatch = condition.match(/(\d+)\/(\d+)/);
        const isFaintedCondition = condition.includes("fnt");

        if (hpMatch) {
            member.currentHp = Math.max(0, Number(hpMatch[1]));
            member.maxHp = Number(hpMatch[2]);
        } else if (isFaintedCondition || condition.trim().startsWith("0")) {
            member.currentHp = 0;
        }

        const statusCode = condition.trim().split(/\s+/)[1] ?? "";
        this.setMemberStatus(member, statusCode);
    }

    protected setPokemonStatus(actor: string, statusCode: string): void {
        const party = this.getPartyBySide(this.getSideFromActor(actor));
        const index = this.findPartyIndex(actor, undefined, party, { preferBench: false });
        if (index >= 0 && party[index]) {
            this.setMemberStatus(party[index], statusCode);
        }
    }

    protected setMemberStatus(member: BattleCombatant, statusCode: string): void {
        member.status = STATUS_CODE_MAP[statusCode] ?? null;
    }

    protected applySimulatorBoost(
        actor: string,
        statCode: string,
        amount: number,
        reverse: boolean
    ): void {
        const party = this.getPartyBySide(this.getSideFromActor(actor));
        const index = this.findPartyIndex(actor, undefined, party, { preferBench: false });
        const stat = index >= 0 ? STAT_CODE_MAP[statCode] : undefined;
        if (!stat || !party[index]) return;

        const direction = reverse ? -1 : 1;
        const current = party[index].statStages?.[stat] ?? 0;
        party[index].statStages = {
            ...createInitialStatStages(),
            ...party[index].statStages,
            [stat]: Math.max(-6, Math.min(6, current + amount * direction)),
        };
    }

    private getSlotActiveIndex(isPlayerSide: boolean, slot: 0 | 1): number | null {
        if (isPlayerSide) {
            return slot === 1 ? this.activePlayerSecondIndex : this.activePlayerIndex;
        }
        return slot === 1 ? this.activeEnemySecondIndex : this.activeEnemyIndex;
    }

    protected findPartyIndex(
        actor: string,
        details: string | undefined,
        party: BattleCombatant[],
        options: { preferBench: boolean } = { preferBench: false }
    ): number {
        const nickname = actor.includes(":")
            ? actor.slice(actor.indexOf(":") + 1).trim()
            : actor.trim();
        const species = details?.split(",")[0]?.trim() ?? "";
        const nicknameId = toMoveId(nickname);
        const speciesId = toMoveId(species);

        const matchingIndexes = party.flatMap((member, index) =>
            toMoveId(member.name) === nicknameId ||
            (speciesId !== "" && toMoveId(member.species ?? member.name) === speciesId)
                ? [index]
                : []
        );
        if (matchingIndexes.length <= 1) return matchingIndexes[0] ?? -1;

        const isPlayerSide = party === this.playerParty;
        const slot = this.getActorSlot(actor);
        const activeIndexes = new Set(
            isPlayerSide ? this.activePlayerIndexes : this.activeEnemyIndexes
        );

        if (options.preferBench) {
            return (
                matchingIndexes.find(
                    (idx) => !activeIndexes.has(idx) && (party[idx]?.currentHp ?? 0) > 0
                ) ??
                matchingIndexes.find((idx) => !activeIndexes.has(idx)) ??
                matchingIndexes[0] ??
                -1
            );
        }

        const slotActiveIndex = this.getSlotActiveIndex(isPlayerSide, slot);
        if (slotActiveIndex !== null && matchingIndexes.includes(slotActiveIndex)) {
            return slotActiveIndex;
        }

        const otherSlotActiveIndex = this.getSlotActiveIndex(
            isPlayerSide,
            slot === 1 ? 0 : 1
        );

        return (
            matchingIndexes.find(
                (idx) => idx !== otherSlotActiveIndex && (party[idx]?.currentHp ?? 0) > 0
            ) ??
            matchingIndexes[0] ??
            -1
        );
    }

    protected getSideFromActor(actor: string): BattleSide {
        return actor.startsWith("p1") ? "player" : "enemy";
    }

    protected getActorSlot(actor: string): 0 | 1 {
        return /^[p][12]b/.test(actor) ? 1 : 0;
    }

    protected getPartyBySide(side: BattleSide): BattleCombatant[] {
        return side === "player" ? this.playerParty : this.enemyParty;
    }
}