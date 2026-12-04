import {
    BATTLE_SYSTEM_AUDIO_FILES,
    HIT_EFFECTIVENESS_FILES,
    type BattleStatusAudioKey,
    type MoveAudioSource,
} from "./battleAudioCatalog";
import { resolveMoveCandidates, resolveStatusMp3Paths } from "./battleAudioResolver";

export type { BattleStatusAudioKey, MoveAudioSource };
export { normalizeAudioSlug } from "./battleAudioResolver";

function encodeSafeAudioUrl(src: string): string {
    try {
        return encodeURI(decodeURI(src));
    } catch {
        return encodeURI(src);
    }
}

function tryPlaySingleAudio(src: string, volume: number): Promise<boolean> {
    if (typeof Audio === "undefined" || !src) return Promise.resolve(false);

    return new Promise<boolean>((resolve) => {
        const audio = new Audio(encodeSafeAudioUrl(src));
        audio.volume = Math.max(0, Math.min(1, volume));

        let settled = false;
        const onSuccess = () => finish(true);
        const onFail = () => finish(false);

        const cleanup = () => {
            audio.removeEventListener("playing", onSuccess);
            audio.removeEventListener("ended", onSuccess);
            audio.removeEventListener("error", onFail);
        };

        const finish = (ok: boolean) => {
            if (settled) return;
            settled = true;
            cleanup();
            resolve(ok);
        };

        audio.addEventListener("playing", onSuccess, { once: true });
        audio.addEventListener("ended", onSuccess, { once: true });
        audio.addEventListener("error", onFail, { once: true });

        void audio.play().catch(onFail);
    });
}

export async function playAudioFile(src: string, volume = 0.8): Promise<void> {
    await tryPlaySingleAudio(src, volume);
}

export async function playAudioWithFallback(
    candidates: string[],
    volume = 0.8
): Promise<boolean> {
    for (const candidate of candidates) {
        const played = await tryPlaySingleAudio(candidate, volume);
        if (played) {
            return true;
        }
    }
    if (candidates.length > 0) {
        console.warn("[SFX] Nenhum áudio tocou para os candidatos:", candidates);
    }
    return false;
}

export async function playAudioSequence(
    sources: string[],
    volume = 0.8,
    gapMs = 40
): Promise<void> {
    for (let i = 0; i < sources.length; i++) {
        await playAudioFile(sources[i]!, volume);
        if (i < sources.length - 1 && gapMs > 0) {
            await new Promise((r) => setTimeout(r, gapMs));
        }
    }
}

export function playHitEffectivenessAudio(
    effectiveness: number,
    volume = 0.8
): void {
    if (effectiveness <= 0) return;
    if (effectiveness > 1) {
        void playAudioFile(
            HIT_EFFECTIVENESS_FILES.superEffective,
            Math.min(1, volume + 0.1)
        );
    } else if (effectiveness < 1) {
        void playAudioFile(HIT_EFFECTIVENESS_FILES.weak, volume);
    } else {
        void playAudioFile(HIT_EFFECTIVENESS_FILES.normal, volume * 0.85);
    }
}

export function playMoveAudio(
    moveOrNameOrId: string | MoveAudioSource,
    volume = 0.8
): Promise<boolean> {
    const candidates = resolveMoveCandidates(moveOrNameOrId);
    if (!candidates.length) return Promise.resolve(false);
    return playAudioWithFallback(candidates, volume);
}

export function playMoveAudioFullSequence(
    moveOrNameOrId: string | MoveAudioSource,
    volume = 0.8
): Promise<boolean> {
    const candidates = resolveMoveCandidates(moveOrNameOrId);
    if (!candidates.length) return Promise.resolve(false);

    const sequenceParts = candidates.filter((path) =>
        /\spart\s+\d+\.mp3$/i.test(path)
    );

    if (sequenceParts.length >= 2) {
        return playAudioSequence(sequenceParts, volume).then(() => true);
    }

    return playAudioWithFallback(candidates, volume);
}

export function playStatusAudio(
    status: BattleStatusAudioKey,
    volume = 0.8
): Promise<boolean> {
    const paths = resolveStatusMp3Paths(status);
    if (!paths.length) return Promise.resolve(false);
    return playAudioWithFallback(paths, volume);
}

export function playConfusedStatusAudio(volume = 0.8): void {
    void playAudioFile(BATTLE_SYSTEM_AUDIO_FILES.statusConfused, volume);
}

export function playStatChangeAudio(raised: boolean, volume = 0.75): void {
    void playAudioFile(
        raised
            ? BATTLE_SYSTEM_AUDIO_FILES.statRiseUp
            : BATTLE_SYSTEM_AUDIO_FILES.statFallDown,
        volume
    );
}

export function playFaintAudio(volume = 0.85): void {
    void playAudioFile(BATTLE_SYSTEM_AUDIO_FILES.faint, volume);
}

export function playHealHpAudio(volume = 0.8): void {
    void playAudioFile(BATTLE_SYSTEM_AUDIO_FILES.healHp, volume);
}

export function playLowHealthAudio(loop = false, volume = 0.65): void {
    void playAudioFile(
        loop
            ? BATTLE_SYSTEM_AUDIO_FILES.healthLowLoop
            : BATTLE_SYSTEM_AUDIO_FILES.healthLow,
        volume
    );
}