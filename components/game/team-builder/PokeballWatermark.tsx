interface PokeballWatermarkProps {
    className: string;
    topColor: string;
}

export function PokeballWatermark({
    className = "",
    topColor = "currentColor",
}: PokeballWatermarkProps) {
    return (
        <svg
            viewBox="0 0 100 100"
            aria-hidden="true"
            className={`pointer-events-none ${className}`}
        >
            <path
                d="M 8 50 A 42 42 0 0 1 92 50 Z"
                fill={topColor}
                fillOpacity="0.28"
            />
            <circle
                cx="50"
                cy="50"
                r="42"
                fill="none"
                stroke="currentColor"
                strokeWidth="5"
            />
            <line
                x1="8"
                y1="50"
                x2="38"
                y2="50"
                stroke="currentColor"
                strokeWidth="5"
            />
            <line
                x1="62"
                y1="50"
                x2="92"
                y2="50"
                stroke="currentColor"
                strokeWidth="5"
            />
            <circle
                cx="50"
                cy="50"
                r="13"
                fill="#0f172a"
                stroke="currentColor"
                strokeWidth="5"
            />
            <circle cx="50" cy="50" r="5" fill="currentColor" />
        </svg>
    );
}