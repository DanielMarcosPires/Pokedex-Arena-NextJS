export class AudioLoopWatcher {
    private rafId: number | null = null;

    start(params: {
        getAudio: () => HTMLAudioElement | null;
        shouldPlay: () => boolean;
        getLoopStart: () => number;
        getLoopEnd: () => number | undefined;
    }): void {
        this.stop();

        if (typeof window === "undefined") return;

        const { getAudio, shouldPlay, getLoopStart, getLoopEnd } = params;

        const tick = () => {
            const audio = getAudio();
            if (!shouldPlay() || !audio) return;

            const explicitEnd = getLoopEnd();
            const durationEnd =
                Number.isFinite(audio.duration) && audio.duration > 0
                    ? audio.duration
                    : undefined;
            const end = explicitEnd ?? durationEnd;

            if (typeof end === "number" && audio.currentTime >= end - 0.03) {
                audio.currentTime = getLoopStart();
            }

            this.rafId = window.requestAnimationFrame(tick);
        };

        this.rafId = window.requestAnimationFrame(tick);
    }

    stop(): void {
        if (this.rafId !== null && typeof window !== "undefined") {
            window.cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
    }
}