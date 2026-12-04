"use client";

import { BiDownArrow } from "react-icons/bi";
import { DEFAULT_STYLE, TYPE_STYLES } from "@/styles/type_styles";
import type { PokemonMoveSummary } from "@/game/pokemon/Pokemon";
import {
    formatDamageClass,
    formatLearnMethod,
    getMoveGradient,
    type MoveDetails,
} from "./MoveHelpers";
import { MoveItemDetails } from "./MoveItemDetails";

interface MoveItemProps {
    move: PokemonMoveSummary;
    details: MoveDetails;
    isOpen: boolean;
    onToggle: () => void;
}

function getDamageBadgeClass(damageClass: string): string {
    if (damageClass === "physical") {
        return "border border-amber-400/30 bg-amber-500/20 text-amber-200";
    }
    if (damageClass === "special") {
        return "border border-violet-400/30 bg-violet-500/20 text-violet-200";
    }
    return "bg-white/10 text-white/75";
}

export default function MoveItem({
    move,
    details,
    isOpen,
    onToggle,
}: MoveItemProps) {
    const learnInfo = formatLearnMethod(move.learnMethod);
    const normalizedType = details?.type?.toLowerCase().trim() ?? "";
    const typeStyle = TYPE_STYLES[normalizedType] ?? DEFAULT_STYLE;
    const cardGradientStyle = details
        ? getMoveGradient(details.damageClass, typeStyle.gradientHex)
        : undefined;

    return (
        <li
            style={cardGradientStyle}
            className="overflow-hidden rounded-xl border border-white/10 bg-white/10 transition-colors"
        >
            <button
                type="button"
                onClick={onToggle}
                aria-expanded={isOpen}
                className="flex w-full items-center justify-between gap-2 px-3.5 py-4 text-lg transition hover:bg-white/10"
            >
                <span className="inline-flex flex-wrap items-center gap-2 text-left">
                    {move.levelLearnedAt > 0 ? (
                        <span className="opacity-75">Lv.{move.levelLearnedAt}</span>
                    ) : (
                        <span
                            className={`rounded-md px-2 py-0.5 text-xs font-medium ${learnInfo.badgeClass}`}
                        >
                            {learnInfo.label}
                        </span>
                    )}
                    <span className="font-medium capitalize">
                        {move.name.replaceAll("-", " ")}
                    </span>
                </span>

                <span className="inline-flex shrink-0 items-center gap-2">
                    {details?.damageClass ? (
                        <span
                            className={`rounded-md px-2 py-0.5 text-sm font-medium ${getDamageBadgeClass(
                                details.damageClass
                            )}`}
                        >
                            {formatDamageClass(details.damageClass)}
                        </span>
                    ) : null}

                    {details?.type ? (
                        <span
                            className={`rounded-md px-2 py-0.5 text-sm font-semibold tracking-wide uppercase ${typeStyle.badge}`}
                        >
                            {details.type}
                        </span>
                    ) : null}

                    <span
                        className={`text-xs opacity-75 transition-transform duration-200 ${
                            isOpen ? "rotate-180" : ""
                        }`}
                    >
                        <BiDownArrow />
                    </span>
                </span>
            </button>

            {isOpen ? (
                <div className="space-y-2.5 border-t border-white/10 bg-black/25 px-4 py-3 text-lg sm:text-sm">
                    <MoveItemDetails
                        details={details}
                        learnDetailText={learnInfo.detailText}
                    />
                </div>
            ) : null}
        </li>
    );
}