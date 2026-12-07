import type { BattleSide } from "@/game/battle/BattleRenderer";

type SideTimers = Record<BattleSide, [number, number]>;

export function decayCombatVisualTimers(shake: SideTimers, attackTimer: SideTimers, dt: number): void {
    for (const side of ["player", "enemy"] as const) {
        for (const slot of [0, 1] as const) {
            shake[side][slot] = Math.max(0, shake[side][slot] - dt);
            attackTimer[side][slot] = Math.max(0, attackTimer[side][slot] - dt);
        }
    }
}
