export interface LoopRange {
    loopStart: number; // em segundos (ex.: 4.2)
    loopEnd?: number;  // em segundos; se omitido, usa a duração total do áudio
    startAt?: number;  // ponto inicial ao começar a tocar (padrão: 0)
}

export class BattleMusicController {
    private audio: HTMLAudioElement | null = null;
    private currentSrc: string | null = null;
    private shouldPlay = false;
    private loopStart = 0;
    private loopEnd: number | undefined = undefined;
    private startAt = 0;
    private rafId: number | null = null;

    playLoop(
        src: string,
        options?: { volume?: number; loopStart?: number; loopEnd?: number; startAt?: number }
    ): void {
        if (typeof window === "undefined") return;

        const volume = options?.volume ?? 0.35;
        this.loopStart = Math.max(0, options?.loopStart ?? 0);
        this.loopEnd =
            typeof options?.loopEnd === "number" && options.loopEnd > this.loopStart
                ? options.loopEnd
                : undefined;
        this.startAt = Math.max(0, options?.startAt ?? 0);
        this.shouldPlay = true;

        const encodedSrc = encodeURI(src);

        if (!this.audio) {
            this.audio = new Audio(encodedSrc);
            this.audio.loop = false;
            this.audio.volume = volume;
            this.currentSrc = src;

            this.audio.addEventListener("loadedmetadata", () => {
                if (!this.audio || !this.shouldPlay) return;
                if (this.startAt > 0 && this.audio.currentTime < 0.2) {
                    this.audio.currentTime = Math.min(this.startAt, this.audio.duration || this.startAt);
                }
            });

            this.audio.addEventListener("error", () => {
                console.warn("[BattleMusicController] Falha ao carregar áudio:", src, this.audio?.error);
            });

            this.audio.addEventListener("ended", () => {
                if (!this.shouldPlay || !this.audio) return;
                this.audio.currentTime = this.loopStart;
                void this.audio.play().catch((err) => {
                    console.warn("[BattleMusicController] Falha ao repetir áudio:", err);
                });
            });
        } else if (this.currentSrc !== src) {
            this.audio.pause();
            this.audio.src = encodedSrc;
            this.audio.load();
            this.audio.currentTime = this.startAt;
            this.currentSrc = src;
            this.audio.loop = false;
            this.audio.volume = volume;
        } else {
            this.audio.loop = false;
            this.audio.volume = volume;
            this.audio.currentTime = this.startAt;
        }

        if (this.audio.readyState >= 1) {
            this.audio.currentTime = this.startAt;
        }

        this.startLoopWatcher();

        void this.audio.play().catch(() => {
            const resumeOnInteract = () => {
                window.removeEventListener("pointerdown", resumeOnInteract);
                window.removeEventListener("keydown", resumeOnInteract);
                if (this.shouldPlay && this.audio) {
                    void this.audio.play().catch(() => {});
                }
            };
            window.addEventListener("pointerdown", resumeOnInteract, { once: true });
            window.addEventListener("keydown", resumeOnInteract, { once: true });
        });
    }

    private startLoopWatcher(): void {
        this.stopLoopWatcher();

        const tick = () => {
            if (!this.shouldPlay || !this.audio) return;

            const end =
                this.loopEnd ??
                (Number.isFinite(this.audio.duration) && this.audio.duration > 0
                    ? this.audio.duration
                    : undefined);

            if (typeof end === "number" && this.audio.currentTime >= end - 0.03) {
                this.audio.currentTime = this.loopStart;
            }

            this.rafId = window.requestAnimationFrame(tick);
        };

        this.rafId = window.requestAnimationFrame(tick);
    }

    private stopLoopWatcher(): void {
        if (this.rafId !== null) {
            window.cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
    }

    stop(): void {
        this.shouldPlay = false;
        this.stopLoopWatcher();
        if (!this.audio) return;
        this.audio.pause();
        this.audio.currentTime = 0;
    }

    destroy(): void {
        this.stop();
        if (this.audio) {
            this.audio.src = "";
            this.audio = null;
        }
        this.currentSrc = null;
    }
}