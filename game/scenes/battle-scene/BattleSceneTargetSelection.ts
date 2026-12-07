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
            requestActive.length > 0
                ? this.currentRequestSlot >= 0 &&
                  this.currentRequestSlot < requestActive.length
                    ? requestActive[this.currentRequestSlot]
                    : requestActive[0]
                : null;

        const slotMoves =
            slotRequest !== null && Array.isArray(slotRequest.moves)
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
            this.activePlayerIndexes,
            true
        );
        const foes = this.getAliveSlots(
            this.enemyParty,
            this.activeEnemyIndexes,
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
        activeIndexes: readonly number[],
        isPlayerSide: boolean
    ): ActiveSlotEntry[] {
        const entries: ActiveSlotEntry[] = [];
        const usedPartyIndexes: number[] = [];
        const candidateIndexes: number[] = [];

        for (let i = 0; i < activeIndexes.length; i += 1) {
            candidateIndexes.push(readFiniteNum(activeIndexes[i], -1));
        }

        if (candidateIndexes.length < 2) {
            const primary = isPlayerSide
                ? readFiniteNum(this.activePlayerIndex, 0)
                : readFiniteNum(this.activeEnemyIndex, 0);
            const secondary = isPlayerSide
                ? readFiniteNum(this.activePlayerSecondIndex, 1)
                : readFiniteNum(this.activeEnemySecondIndex, 1);

            if (candidateIndexes.length === 0) {
                candidateIndexes.push(primary);
                if (secondary !== primary && secondary >= 0 && secondary < party.length) {
                    candidateIndexes.push(secondary);
                } else if (party.length > 1 && primary !== 1) {
                    candidateIndexes.push(1);
                }
            } else if (
                secondary >= 0 &&
                secondary < party.length &&
                secondary !== candidateIndexes[0]
            ) {
                candidateIndexes.push(secondary);
            } else if (party.length > 1) {
                for (let fallbackIdx = 0; fallbackIdx < party.length; fallbackIdx += 1) {
                    if (
                        fallbackIdx !== candidateIndexes[0] &&
                        readFiniteNum(party[fallbackIdx].currentHp, 0) > 0
                    ) {
                        candidateIndexes.push(fallbackIdx);
                        break;
                    }
                }
            }
        }

        for (let slot = 0; slot < candidateIndexes.length; slot += 1) {
            let partyIndex = candidateIndexes[slot];

            if (partyIndex < 0 || partyIndex >= party.length) {
                continue;
            }

            let alreadyUsed = false;
            for (let i = 0; i < usedPartyIndexes.length; i += 1) {
                if (usedPartyIndexes[i] === partyIndex) {
                    alreadyUsed = true;
                    break;
                }
            }

            if (alreadyUsed) {
                for (let alt = 0; alt < party.length; alt += 1) {
                    let altUsed = false;
                    for (let j = 0; j < usedPartyIndexes.length; j += 1) {
                        if (usedPartyIndexes[j] === alt) {
                            altUsed = true;
                            break;
                        }
                    }
                    if (!altUsed && readFiniteNum(party[alt].currentHp, 0) > 0) {
                        partyIndex = alt;
                        alreadyUsed = false;
                        break;
                    }
                }
            }

            const combatant = party[partyIndex];
            if (readFiniteNum(combatant.currentHp, 0) <= 0) {
                continue;
            }

            usedPartyIndexes.push(partyIndex);
            entries.push({
                slot,
                partyIndex,
                name: readNonEmptyStr(combatant.name, "Pokémon"),
            });
        }

        return entries;
    }

    private buildTargetsForMove(
        moveTarget: string,
        actorSlot: number,
        allies: readonly ActiveSlotEntry[],
        foes: readonly ActiveSlotEntry[]
    ): CandidateTarget[] {
        const foeTargets: CandidateTarget[] = [];
        for (let i = 0; i < foes.length; i += 1) {
            const foe = foes[i];
            foeTargets.push({
                loc: foe.slot + 1,
                name: foe.name,
                side: "enemy",
                partyIndex: foe.partyIndex,
            });
        }

        const allAllyTargets: CandidateTarget[] = [];
        const otherAllyTargets: CandidateTarget[] = [];
        for (let i = 0; i < allies.length; i += 1) {
            const ally = allies[i];
            const mapped: CandidateTarget = {
                loc: -(ally.slot + 1),
                name: ally.name,
                side: "player",
                partyIndex: ally.partyIndex,
            };
            allAllyTargets.push(mapped);
            if (ally.slot !== actorSlot) {
                otherAllyTargets.push(mapped);
            }
        }

        switch (moveTarget) {
            case "normal":
            case "adjacentFoe":
                return foeTargets;
            case "adjacentAlly":
                return otherAllyTargets;
            case "adjacentAllyOrSelf":
                return allAllyTargets;
            case "any": {
                const combined: CandidateTarget[] = [];
                for (let i = 0; i < foeTargets.length; i += 1) {
                    combined.push(foeTargets[i]);
                }
                for (let i = 0; i < otherAllyTargets.length; i += 1) {
                    combined.push(otherAllyTargets[i]);
                }
                return combined;
            }
            default:
                return foeTargets;
        }
    }
}