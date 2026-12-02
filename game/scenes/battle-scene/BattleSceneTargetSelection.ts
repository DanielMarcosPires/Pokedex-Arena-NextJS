import { BattleSceneProtocol } from "./BattleSceneProtocol";
import type { BattleSide } from "../../battle/BattleRenderer";
import type { BattleCombatant } from "../../battle/BattleStats";

interface ActiveSlotEntry {
    slot: number;
    partyIndex: number;
    name: string;
}

interface CandidateTarget {
    loc: number;
    name: string;
    side: BattleSide;
    partyIndex: number;
}

export abstract class BattleSceneTargetSelection extends BattleSceneProtocol {
    protected beginTargetSelection(moveIndex: number): boolean {
        if (
            this.ruleset.format !== "doubles" ||
            (this.simulatorRequest?.active?.length ?? 0) < 2
        ) {
            return false;
        }

        const moveTarget =
            this.simulatorRequest?.active?.[this.currentRequestSlot]?.moves?.[moveIndex]
                ?.target;
        if (!moveTarget) return false;

        const allies = this.getAliveSlots(this.playerParty, this.activePlayerIndexes);
        const foes = this.getAliveSlots(this.enemyParty, this.activeEnemyIndexes);
        const targets = this.buildTargetsForMove(moveTarget, this.currentRequestSlot, allies, foes);

        if (targets.length === 0) return false;

        this.targetOptions = targets.map(({ loc, name, side, partyIndex }) => ({
            choice: loc > 0 ? `+${loc}` : String(loc),
            name,
            side,
            partyIndex,
        }));
        this.targetingMoveSlot = moveIndex;
        this.phase = "targeting";
        this.selectedMoveIndex = 0;
        this.statusMessage = `Escolha o alvo para ${this.choosingPokemon.moves[moveIndex].name}.`;
        this.emitBattleState();
        return true;
    }

    private getAliveSlots(
        party: readonly BattleCombatant[],
        activeIndexes: readonly number[]
    ): ActiveSlotEntry[] {
        return activeIndexes.flatMap((partyIndex, slot) => {
            const combatant = party[partyIndex];
            if (!combatant || combatant.currentHp <= 0) return [];
            return [{ slot, partyIndex, name: combatant.name }];
        });
    }

    private buildTargetsForMove(
        moveTarget: string,
        actorSlot: number,
        allies: readonly ActiveSlotEntry[],
        foes: readonly ActiveSlotEntry[]
    ): CandidateTarget[] {
        const toFoe = ({ slot, partyIndex, name }: ActiveSlotEntry): CandidateTarget => ({
            loc: slot + 1,
            name,
            side: "enemy",
            partyIndex,
        });

        const toAlly = ({ slot, partyIndex, name }: ActiveSlotEntry): CandidateTarget => ({
            loc: -(slot + 1),
            name,
            side: "player",
            partyIndex,
        });

        const otherAllies = allies.filter(({ slot }) => slot !== actorSlot);

        switch (moveTarget) {
            case "normal":
            case "adjacentFoe":
                return foes.map(toFoe);
            case "adjacentAlly":
                return otherAllies.map(toAlly);
            case "adjacentAllyOrSelf":
                return allies.map(toAlly);
            case "any":
                return [...foes.map(toFoe), ...otherAllies.map(toAlly)];
            default:
                return [];
        }
    }
}