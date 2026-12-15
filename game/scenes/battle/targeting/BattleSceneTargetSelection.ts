import { battlePrompts } from "../../../battle/turn/battlePrompts";
import { resolveTargets, type ActiveSlot } from "../../../battle/turn/targetSlots";
import { isLockedMoveRequest } from "../../../battle/turn/requestChoices";
import { BattleSceneProtocol } from "../protocol/BattleSceneProtocol";
import type { BattleCombatant } from "../../../battle/BattleStats";

function readNonEmptyStr(value: unknown, fallback: string): string {
    if (typeof value !== "string") {
        return fallback;
    }
    const clean = value.trim();
    return clean.length > 0 ? clean : fallback;
}

export abstract class BattleSceneTargetSelection extends BattleSceneProtocol {
    protected beginTargetSelection(moveIndex: number): boolean {
        const requestActive =
            this.hasSimulatorRequest && Array.isArray(this.simulatorRequest.active)
                ? this.simulatorRequest.active
                : [];
        const formatStr = readNonEmptyStr(this.ruleset.format, "").toLowerCase();
        const isDoublesContext =
            formatStr.indexOf("double") >= 0 || requestActive.length >= 2;

        if (!isDoublesContext) {
            return false;
        }

        const slotRequest =
            requestActive[this.currentRequestSlot] ?? null;

        const slotMoves = Array.isArray(slotRequest?.moves)
            ? slotRequest.moves
            : [];

        if (isLockedMoveRequest(slotMoves)) return false;

        const rawTargetFromRequest =
            moveIndex >= 0 && moveIndex < slotMoves.length
                ? readNonEmptyStr(slotMoves[moveIndex].target, "")
                : "";

        const chooserMoves = Array.isArray(this.choosingPokemon.moves)
            ? this.choosingPokemon.moves
            : [];
        const rawTargetFromMove =
            moveIndex >= 0 && moveIndex < chooserMoves.length
                ? readNonEmptyStr(chooserMoves[moveIndex].target, "")
                : "";

        const rawTarget =
            rawTargetFromRequest.length > 0 ? rawTargetFromRequest : rawTargetFromMove;

        const moveTarget = rawTarget.length > 0 ? rawTarget : "normal";
        const allies = this.getAliveSlots(
            this.playerParty,
            true
        );
        const foes = this.getAliveSlots(
            this.enemyParty,
            false
        );
        const targets = resolveTargets(
            moveTarget,
            this.currentRequestSlot,
            allies,
            foes
        );

        if (targets.length === 0) {
            return false;
        }

        this.targetOptions = targets.map(({ choice, label, side, partyIndex }) => ({
            choice: String(choice), name: label, side, partyIndex,
        }));
        this.targetingMoveSlot = moveIndex;
        this.phase = "targeting";
        this.selectedMoveIndex = 0;

        const moveDisplayName =
            moveIndex >= 0 && moveIndex < chooserMoves.length
                ? readNonEmptyStr(chooserMoves[moveIndex].name, "o golpe")
                : "o golpe";
        this.statusMessage = battlePrompts.target(moveDisplayName);
        this.emitBattleState();
        return true;
    }

    private getAliveSlots(
        party: readonly BattleCombatant[],
        isPlayerSide: boolean
    ): ActiveSlot[] {
        const activeIndexes = isPlayerSide
            ? [
                this.activePlayerIndex,
                this.activePlayerSecondIndex,
            ]
            : [
                this.activeEnemyIndex,
                this.activeEnemySecondIndex,
            ];

        const entries: ActiveSlot[] = [];
        const usedIndexes = new Set<number>();

        activeIndexes.forEach((partyIndex, slot) => {
            if (
                !Number.isInteger(partyIndex) ||
                partyIndex < 0 ||
                partyIndex >= party.length ||
                usedIndexes.has(partyIndex)
            ) {
                return;
            }

            const combatant = party[partyIndex];

            if (combatant.currentHp <= 0) {
                return;
            }

            usedIndexes.add(partyIndex);

            entries.push({
                slot,
                partyIndex,
                name: readNonEmptyStr(
                    combatant.name,
                    "Pokémon"
                ),
            });
        });

        return entries;
    }
}
