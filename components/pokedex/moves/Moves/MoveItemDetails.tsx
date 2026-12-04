import type { MoveDetails } from "./MoveHelpers";

interface MoveItemDetailsProps {
    details: MoveDetails;
    learnDetailText: string;
}

export function MoveItemDetails({ details, learnDetailText }: MoveItemDetailsProps) {
    if (!details) {
        return <p className="opacity-70">Carregando detalhes...</p>;
    }

    const accuracyLabel =
        typeof details.accuracy === "number" ? `${details.accuracy}%` : "—";

    return (
        <>
            <div className="flex flex-wrap gap-x-5 gap-y-1.5 opacity-90">
                <span>
                    Poder: <strong>{details.power ?? "—"}</strong>
                </span>
                <span>
                    Precisão: <strong>{accuracyLabel}</strong>
                </span>
                <span>
                    PP: <strong>{details.pp ?? "—"}</strong>
                </span>
                <span>
                    Aprendizado: <strong>{learnDetailText}</strong>
                </span>
            </div>

            <div className="space-y-1">
                <p className="text-sm font-bold">Descrição:</p>
                <p className="leading-relaxed opacity-85">{details.description}</p>
            </div>
        </>
    );
}