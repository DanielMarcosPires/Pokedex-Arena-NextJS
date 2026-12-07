import { useMemo, useState } from "react";
import {
    filterLearnableMovesForGeneration,
    isSpeciesAvailableForGeneration,
    toMoveId,
    type BattleRuleset,
} from "@/game/battle/pokemonShowdownSimulator";
import { extractAvailableMoves, type PokemonMoveOption } from "../../team-builder/PokemonActionModal";
import type { SelectablePokemon } from "../../team-builder/PartySlotsPreview";
import { MAX_TEAM_SIZE } from "../gameCanvasHelpers";

interface UseTeamBuilderStateParams {
    pool: SelectablePokemon[];
    ruleset: BattleRuleset;
    onBeforeTeamChange: (target: "player" | "enemy") => void;
    onError: (message: string) => void;
}

interface TeamMutationResult {
    team: SelectablePokemon[];
    moves: PokemonMoveOption[][];
}

interface CaughtError {
    message: string;
}

function toCaughtError(rawErr: unknown): CaughtError {
    if (typeof rawErr === "object" && rawErr !== null && "message" in rawErr) {
        const record = rawErr as { message: unknown };
        if (typeof record.message === "string") {
            return { message: record.message };
        }
    }
    return { message: "" };
}

function formatErrorMessage(rawErr: unknown, fallbackMessage: string): string {
    const text = toCaughtError(rawErr).message.trim();
    if (text.length > 0) return text;
    return fallbackMessage;
}

function toCanonicalMoveKey(move: PokemonMoveOption): string {
    const source = move.id.trim().length > 0 ? move.id : move.name;
    return toMoveId(source).replace(/\d+$/, "");
}

function deduplicateMoves(moves: PokemonMoveOption[]): PokemonMoveOption[] {
    const seen = new Set<string>();
    const unique: PokemonMoveOption[] = [];

    for (let i = 0; i < moves.length; i += 1) {
        const move = moves[i];
        const key = toCanonicalMoveKey(move);
        if (key.length === 0 || seen.has(key)) continue;
        seen.add(key);
        unique.push(move);
        if (unique.length >= 4) break;
    }

    return unique;
}

function pickRandomUniqueMoves(moves: PokemonMoveOption[], count: number): PokemonMoveOption[] {
    const candidates = deduplicateMoves(moves);
    for (let i = candidates.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const temp = candidates[i];
        candidates[i] = candidates[j];
        candidates[j] = temp;
    }

    const picked: PokemonMoveOption[] = [];
    const limit = count < candidates.length ? count : candidates.length;
    for (let i = 0; i < limit; i += 1) {
        picked.push(candidates[i]);
    }
    return picked;
}

function buildAllowedMoveIds(learnable: Array<{ id?: string; name?: string }>): Set<string> {
    const allowed = new Set<string>();
    for (let i = 0; i < learnable.length; i += 1) {
        const entry = learnable[i];
        const rawId = typeof entry.id === "string" ? entry.id.trim() : "";
        const rawName = typeof entry.name === "string" ? entry.name.trim() : "";
        const key = toMoveId(rawId.length > 0 ? rawId : rawName);
        if (key.length > 0) {
            allowed.add(key);
        }
    }
    return allowed;
}

function filterMovesByAllowedIds(
    moves: PokemonMoveOption[],
    allowedIds: Set<string>
): PokemonMoveOption[] {
    const filtered: PokemonMoveOption[] = [];
    for (let i = 0; i < moves.length; i += 1) {
        const move = moves[i];
        const rawId = move.id.trim();
        const key = toMoveId(rawId.length > 0 ? rawId : move.name);
        if (key.length > 0 && allowedIds.has(key)) {
            filtered.push(move);
        }
    }
    return filtered;
}

export function useTeamBuilderState({
    pool,
    ruleset,
    onBeforeTeamChange,
    onError,
}: UseTeamBuilderStateParams) {
    const [playerTeam, setPlayerTeam] = useState<SelectablePokemon[]>([]);
    const [enemyTeam, setEnemyTeam] = useState<SelectablePokemon[]>([]);
    const [playerMovesBySlot, setPlayerMovesBySlot] = useState<PokemonMoveOption[][]>([]);
    const [enemyMovesBySlot, setEnemyMovesBySlot] = useState<PokemonMoveOption[][]>([]);

    const availablePool = useMemo(() => {
        const filtered: SelectablePokemon[] = [];
        for (let i = 0; i < pool.length; i += 1) {
            const candidate = pool[i];
            if (isSpeciesAvailableForGeneration(ruleset.generation, candidate.name)) {
                filtered.push(candidate);
            }
        }
        return filtered;
    }, [pool, ruleset.generation]);

    function mutateTeam(
        target: "player" | "enemy",
        fn: (
            team: SelectablePokemon[],
            moves: PokemonMoveOption[][]
        ) => TeamMutationResult
    ) {
        onBeforeTeamChange(target);
        const currentTeam = target === "player" ? playerTeam : enemyTeam;
        const currentMoves = target === "player" ? playerMovesBySlot : enemyMovesBySlot;
        const nextResult = fn(currentTeam, currentMoves);

        if (target === "player") {
            setPlayerTeam(nextResult.team);
            setPlayerMovesBySlot(nextResult.moves);
            return;
        }
        setEnemyTeam(nextResult.team);
        setEnemyMovesBySlot(nextResult.moves);
    }

    function addPokemon(
        target: "player" | "enemy",
        pokemon: SelectablePokemon,
        selectedMoves: PokemonMoveOption[] = []
    ) {
        const currentTeam = target === "player" ? playerTeam : enemyTeam;
        if (currentTeam.length >= MAX_TEAM_SIZE) return;
        onBeforeTeamChange(target);

        const uniqueMoves = deduplicateMoves(selectedMoves);
        if (target === "player") {
            setPlayerTeam((prev) => {
                if (prev.length >= MAX_TEAM_SIZE) return prev;
                return [...prev, pokemon];
            });
            setPlayerMovesBySlot((prev) => {
                if (prev.length >= MAX_TEAM_SIZE) return prev;
                return [...prev, uniqueMoves];
            });
            return;
        }

        setEnemyTeam((prev) => {
            if (prev.length >= MAX_TEAM_SIZE) return prev;
            return [...prev, pokemon];
        });
        setEnemyMovesBySlot((prev) => {
            if (prev.length >= MAX_TEAM_SIZE) return prev;
            return [...prev, uniqueMoves];
        });
    }

    function removePokemon(target: "player" | "enemy", index: number) {
        onBeforeTeamChange(target);
        const currentTeam = target === "player" ? playerTeam : enemyTeam;
        const currentMoves = target === "player" ? playerMovesBySlot : enemyMovesBySlot;

        const nextTeam: SelectablePokemon[] = [];
        for (let i = 0; i < currentTeam.length; i += 1) {
            if (i !== index) {
                nextTeam.push(currentTeam[i]);
            }
        }

        const nextMoves: PokemonMoveOption[][] = [];
        for (let i = 0; i < currentMoves.length; i += 1) {
            if (i !== index) {
                nextMoves.push(currentMoves[i]);
            }
        }

        if (target === "player") {
            setPlayerTeam(nextTeam);
            setPlayerMovesBySlot(nextMoves);
            return;
        }
        setEnemyTeam(nextTeam);
        setEnemyMovesBySlot(nextMoves);
    }

    function updateMoves(
        target: "player" | "enemy",
        index: number,
        moves: PokemonMoveOption[]
    ) {
        onBeforeTeamChange(target);
        const currentMoves = target === "player" ? playerMovesBySlot : enemyMovesBySlot;
        const uniqueMoves = deduplicateMoves(moves);

        const nextMoves: PokemonMoveOption[][] = [];
        for (let i = 0; i < currentMoves.length; i += 1) {
            nextMoves.push(i === index ? uniqueMoves : currentMoves[i]);
        }

        if (target === "player") {
            setPlayerMovesBySlot(nextMoves);
            return;
        }
        setEnemyMovesBySlot(nextMoves);
    }

    async function randomizeOne(target: "player" | "enemy") {
        const currentTeam = target === "player" ? playerTeam : enemyTeam;
        if (availablePool.length === 0 || currentTeam.length >= MAX_TEAM_SIZE) return;

        const chosenIndex = Math.floor(Math.random() * availablePool.length);
        const chosen = availablePool[chosenIndex];

        try {
            const availableMoves = extractAvailableMoves(chosen);
            const learnable = await filterLearnableMovesForGeneration(
                ruleset.generation,
                chosen.name,
                availableMoves
            );
            if (learnable.length === 0) {
                onError(`Não há golpes válidos para ${chosen.name} nesta geração.`);
                return;
            }

            const allowedIds = buildAllowedMoveIds(learnable);
            const fullLearnableOptions = filterMovesByAllowedIds(availableMoves, allowedIds);
            const sourceList =
                fullLearnableOptions.length > 0
                    ? fullLearnableOptions
                    : (learnable as PokemonMoveOption[]);
            const randomUniqueMoves = pickRandomUniqueMoves(sourceList, 4);

            addPokemon(target, chosen, randomUniqueMoves);
        } catch (err) {
            onError(formatErrorMessage(err, "Não foi possível sortear golpes válidos."));
        }
    }

    function clearTeam(target: "player" | "enemy") {
        onBeforeTeamChange(target);
        if (target === "player") {
            setPlayerTeam([]);
            setPlayerMovesBySlot([]);
            return;
        }
        setEnemyTeam([]);
        setEnemyMovesBySlot([]);
    }

    return {
        playerTeam,
        setPlayerTeam,
        enemyTeam,
        setEnemyTeam,
        playerMovesBySlot,
        setPlayerMovesBySlot,
        enemyMovesBySlot,
        setEnemyMovesBySlot,
        availablePool,
        mutateTeam,
        addPokemon,
        removePokemon,
        updateMoves,
        randomizeOne,
        clearTeam,
    };
}