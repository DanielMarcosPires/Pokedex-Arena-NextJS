"use client";

export type ActiveStatusCondition =
    | "poison"
    | "bad-poison"
    | "sleep"
    | "none"
    | null
    | undefined;

export function ActivePokemonStatusBadge({
    status,
}: {
    status: ActiveStatusCondition;
}) {
    if (!status || status === "none") return null;

    if (status === "poison" || status === "bad-poison") {
        const isToxic = status === "bad-poison";
        return (
            <span
                title={isToxic ? "Gravemente envenenado" : "Envenenado"}
                className="ml-2 inline-flex shrink-0 items-center rounded border border-purple-300/40 bg-purple-600/90 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-purple-50"
            >
                {isToxic ? "TOX" : "PSN"}
            </span>
        );
    }

    if (status === "sleep") {
        return (
            <span
                title="Dormindo"
                className="ml-2 inline-flex shrink-0 items-center rounded border border-slate-300/40 bg-slate-600/90 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-100"
            >
                SLP
            </span>
        );
    }

    return null;
}