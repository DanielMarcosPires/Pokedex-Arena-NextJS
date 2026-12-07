import { BattleSceneProtocol } from "../protocol/BattleSceneProtocol";
import type { BattleSide } from "../../../battle/BattleRenderer";
import type { BattleCombatant } from "../../../battle/BattleStats";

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

function readNonEmptyStr(value: unknown, fallback: string): string {
    if (typeof value !== "string") {
        return fallback;
    }
    const clean = value.trim();
    return clean.length > 0 ? clean : fallback;
}

function isSelfOrAllTarget(targetCode: string): boolean {
    const normalized = readNonEmptyStr(targetCode, "").toLowerCase();
    return (
        normalized === "self" ||
        normalized === "all" ||
        normalized === "alladjacent" ||
        normalized === "alladjacentfoes" ||
        normalized === "foeside" ||
        normalized === "allyside" ||
        normalized === "allyteam" ||
        normalized === "randomnormal"
    );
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

        if (isSelfOrAllTarget(rawTarget)) {
            return false;
        }

        const moveTarget = rawTarget.length > 0 ? rawTarget : "normal";
        const allies = this.getAliveSlots(
            this.playerParty,
            true
        );
        const foes = this.getAliveSlots(
            this.enemyParty,
            false
        );
        const targets = this.buildTargetsForMove(
            moveTarget,
            this.currentRequestSlot,
            allies,
            foes
        );

        if (targets.length === 0) {
            return false;
        }

        const nextTargetOptions: Array<{
            choice: string;
            name: string;
            side: BattleSide;
            partyIndex: number;
        }> = [];

        for (let i = 0; i < targets.length; i += 1) {
            const candidate = targets[i];
            nextTargetOptions.push({
                choice:
                    candidate.loc > 0
                        ? `+${candidate.loc}`
                        : String(candidate.loc),
                name: candidate.name,
                side: candidate.side,
                partyIndex: candidate.partyIndex,
            });
        }

        this.targetOptions = nextTargetOptions;
        this.targetingMoveSlot = moveIndex;
        this.phase = "targeting";
        this.selectedMoveIndex = 0;

        const moveDisplayName =
            moveIndex >= 0 && moveIndex < chooserMoves.length
                ? readNonEmptyStr(chooserMoves[moveIndex].name, "o golpe")
                : "o golpe";
        this.statusMessage = `Escolha o alvo para ${moveDisplayName}.`;
        this.emitBattleState();
        return true;
    }

    private getAliveSlots(
        party: readonly BattleCombatant[],
        isPlayerSide: boolean
    ): ActiveSlotEntry[] {
        const activeIndexes = isPlayerSide
            ? [
                this.activePlayerIndex,
                this.activePlayerSecondIndex,
            ]
            : [
                this.activeEnemyIndex,
                this.activeEnemySecondIndex,
            ];

        const entries: ActiveSlotEntry[] = [];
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

    private buildTargetsForMove(
        moveTarget: string,
        actorSlot: number,
        allies: readonly ActiveSlotEntry[],
        foes: readonly ActiveSlotEntry[]
    ): CandidateTarget[] {
        const foeTargets: CandidateTarget[] = foes.map(
            (foe) => ({
                loc: foe.slot + 1,
                name: foe.name,
                side: "enemy",
                partyIndex: foe.partyIndex,
            })
        );

        const allyTargets: CandidateTarget[] = allies.map(
            (ally) => ({
                loc: -(ally.slot + 1),
                name: ally.name,
                side: "player",
                partyIndex: ally.partyIndex,
            })
        );

        const otherAllyTargets = allyTargets.filter(
            (ally) => ally.loc !== -(actorSlot + 1)
        );

        switch (moveTarget.toLowerCase()) {
            case "normal":
            case "any":
                return [
                    ...foeTargets,
                    ...otherAllyTargets,
                ];

            case "adjacentfoe":
                return foeTargets;

            case "adjacentally":
                return otherAllyTargets;

            case "adjacentallyorself":
                return allyTargets;

            default:
                return [];
        }
    }
}