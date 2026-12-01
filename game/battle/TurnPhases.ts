export type BattleTurnPhase = "initial" | "resolution" | "final";

export class BattleTurnPhases {
    private current: BattleTurnPhase = "initial";

    get phase(): BattleTurnPhase {
        return this.current;
    }

    reset(): void {
        this.current = "initial";
    }

    beginInitial(): void {
        this.current = "initial";
    }

    beginResolution(): void {
        if (this.current === "initial") {
            this.current = "resolution";
        }
    }

    beginFinal(): void {
        this.current = "final";
    }

    completeFinal(): void {
        if (this.current === "final") {
            this.current = "initial";
        }
    }
}
