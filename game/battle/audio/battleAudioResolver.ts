import {
    CUSTOM_MOVE_FILES,
    GEN3_MOVES_BASE_PATH,
    STATUS_AUDIO_FILES,
    type BattleStatusAudioKey,
    type MoveAudioSource,
} from "./battleAudioCatalog";

const SMALL_WORDS = new Set(["of", "the", "and", "in", "on", "to", "a", "an"]);

export function normalizeAudioSlug(value: string): string {
    return (value || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
}

function slugToTitleCaseWords(slug: string, joiner: string): string {
    const words = slug.split("-").filter(Boolean);
    if (!words.length) return "";

    const formatted = words.map((word, index) => {
        if (index > 0 && SMALL_WORDS.has(word)) {
            return word;
        }
        return word.charAt(0).toUpperCase() + word.slice(1);
    });

    return `${formatted.join(joiner)}.mp3`;
}

export function toFullAudioPath(fileOrPath: string): string {
    if (!fileOrPath) return "";
    if (fileOrPath.startsWith("/")) return fileOrPath;
    return `${GEN3_MOVES_BASE_PATH}/${fileOrPath}`;
}

function buildAutoCandidatesFromSlug(slug: string): string[] {
    if (!slug) return [];

    const spaceTitle = slugToTitleCaseWords(slug, " ");
    const baseTitleNoExt = spaceTitle.replace(/\.mp3$/i, "");
    const hyphenTitle = slugToTitleCaseWords(slug, "-");
    const rawSpace = `${slug.replace(/-/g, " ")}.mp3`;
    const rawHyphen = `${slug}.mp3`;
    const part1Space = `${baseTitleNoExt} part 1.mp3`;
    const hit1Space = `${baseTitleNoExt} 1hit.mp3`;
    const hit2Space = `${baseTitleNoExt} 2hits.mp3`;

    const uniqueFiles = Array.from(
        new Set(
            [
                spaceTitle,
                hit1Space,
                hit2Space,
                part1Space,
                hyphenTitle,
                rawSpace,
                rawHyphen,
            ].filter(Boolean)
        )
    );

    return uniqueFiles.map(toFullAudioPath);
}

function stripTrailingNumericSuffix(slug: string): string {
    return slug
        .replace(/-(?:\d+|0|1hit|2hits|part-1|part-2)$/i, "")
        .replace(/-+$/g, "");
}

export function resolveMoveCandidates(
    moveOrNameOrId: string | MoveAudioSource
): string[] {
    if (typeof moveOrNameOrId === "object" && moveOrNameOrId !== null) {
        const direct = moveOrNameOrId.audioFile || moveOrNameOrId.sfx;
        if (direct) {
            return [toFullAudioPath(direct)].filter(Boolean);
        }
    }

    const rawSources: string[] =
        typeof moveOrNameOrId === "string"
            ? [moveOrNameOrId]
            : [moveOrNameOrId?.name || "", moveOrNameOrId?.id || ""].filter(Boolean);

    const allCandidates: string[] = [];

    for (const rawKey of rawSources) {
        const baseSlug = normalizeAudioSlug(rawKey);
        if (!baseSlug) continue;

        const cleanedSlug = stripTrailingNumericSuffix(baseSlug);
        const slugsToTry = Array.from(
            new Set([baseSlug, cleanedSlug].filter(Boolean))
        );

        for (const slug of slugsToTry) {
            const custom = CUSTOM_MOVE_FILES[slug];
            if (custom) {
                const customList = (Array.isArray(custom) ? custom : [custom]).map(
                    toFullAudioPath
                );
                allCandidates.push(...customList);
            }
            allCandidates.push(...buildAutoCandidatesFromSlug(slug));
        }
    }

    return Array.from(new Set(allCandidates.filter(Boolean)));
}

export function resolveStatusMp3Paths(status: BattleStatusAudioKey): string[] {
    const entry = STATUS_AUDIO_FILES[status];
    if (!entry) return [];

    const list = Array.isArray(entry) ? entry : [entry];
    return list.map(toFullAudioPath).filter(Boolean);
}