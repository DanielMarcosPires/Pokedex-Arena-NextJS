export type BattleTurnPhase = "initial" | "resolution" | "final";

export class BattleTurnPhases {
    private current: BattleTurnPhase = "initial";

    get phase(): BattleTurnPhase {
        return this.current;
    }

    startTurn(): void {
        this.current = "initial";
    }

    beginInitial(): void {
        this.startTurn();
    }

    beginResolution(): void {
        this.current = "resolution";
    }

    beginFinal(): void {
        this.current = "final";
    }

    reset(): void {
        this.current = "initial";
    }
}