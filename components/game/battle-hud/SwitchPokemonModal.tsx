"use client";

import { SelectablePokemon } from "../team-builder/PartySlotsPreview";

export type MemberStatusCondition =
    | "poison"
    | "bad-poison"
    | "sleep"
    | "burn"
    | "paralysis"
    | "freeze"
    | "none"
    | null;

export interface BattlePartyMember {
    index: number;
    pokemon: SelectablePokemon;
    currentHp: number;
    maxHp: number;
    status: MemberStatusCondition;
    isActive: boolean;
    isFainted: boolean;
}
