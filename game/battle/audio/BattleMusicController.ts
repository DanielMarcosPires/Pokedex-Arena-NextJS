import { AudioLoopWatcher } from "./audioLoopWatcher";

export interface LoopRange {
    loopStart: number; // em segundos (ex.: 4.2)
    loopEnd: number;  // em segundos; se omitido, usa a duração total do áudio
    startAt: number;  // ponto inicial ao começar a tocar (padrão: 0)
}

export interface PlayLoopOptions extends LoopRange {
    volume: number;
}

function normalizeAudioSrc(src: string): string {
    try {
        const decoded = decodeURI(src);
        return encodeURI(decoded);
    } catch {
        return encodeURI(src);
    }
}

export class BattleMusicController {
    private audio: HTMLAudioElement | null = null;
    private currentSrc: string | null = null;
    private shouldPlay = false;
    private loopStart = 0;
    private loopEnd: number | undefined = undefined;
    private startAt = 0;
    private cleanupAutoplayListeners: (() => void) | null = null;
    private readonly watcher = new AudioLoopWatcher();

    private clearAutoplayListeners(): void {
        if (this.cleanupAutoplayListeners) {
            this.cleanupAutoplayListeners();
            this.cleanupAutoplayListeners = null;
        }
    }

    private applyStartPosition(): void {
        if (!this.audio) return;
        const maxDuration =
            Number.isFinite(this.audio.duration) && this.audio.duration > 0
                ? this.audio.duration
                : this.startAt;
        this.audio.currentTime = Math.min(this.startAt, maxDuration);
    }

    private ensureAudioElement(rawSrc: string, encodedSrc: string, volume: number): HTMLAudioElement {
        if (!this.audio) {
            const element = new Audio(encodedSrc);
            element.loop = false;
            element.volume = volume;
            this.currentSrc = rawSrc;

            element.addEventListener("loadedmetadata", () => {
                if (!this.audio || !this.shouldPlay) return;
                if (this.startAt > 0 && this.audio.currentTime < 0.2) {
                    this.applyStartPosition();
                }
            });

            element.addEventListener("error", () => {
                console.warn(
                    "[BattleMusicController] Falha ao carregar áudio:",
                    rawSrc,
                    this.audio?.error
                );
            });

            element.addEventListener("ended", () => {
                if (!this.shouldPlay || !this.audio) return;
                this.audio.currentTime = this.loopStart;
                void this.audio.play().catch((err) => {
                    console.warn("[BattleMusicController] Falha ao repetir áudio:", err);
                });
            });

            this.audio = element;
            return element;
        }

        if (this.currentSrc !== rawSrc) {
            this.audio.pause();
            this.audio.src = encodedSrc;
            this.audio.load();
            this.currentSrc = rawSrc;
        }

        this.audio.loop = false;
        this.audio.volume = volume;
        return this.audio;
    }

    private scheduleAutoplayResume(): void {
        if (typeof window === "undefined") return;
        this.clearAutoplayListeners();

        const resumeOnInteract = () => {
            this.clearAutoplayListeners();
            if (this.shouldPlay && this.audio) {
                void this.audio.play().catch(() => {});
            }
        };

        window.addEventListener("pointerdown", resumeOnInteract, { once: true });
        window.addEventListener("keydown", resumeOnInteract, { once: true });

        this.cleanupAutoplayListeners = () => {
            window.removeEventListener("pointerdown", resumeOnInteract);
            window.removeEventListener("keydown", resumeOnInteract);
        };
    }

    playLoop(src: string, options?: PlayLoopOptions): void {
        if (typeof window === "undefined") return;

        const volume = options?.volume ?? 0.35;
        this.loopStart = Math.max(0, options?.loopStart ?? 0);
        this.loopEnd =
            typeof options?.loopEnd === "number" && options.loopEnd > this.loopStart
                ? options.loopEnd
                : undefined;
        this.startAt = Math.max(0, options?.startAt ?? 0);
        this.shouldPlay = true;

        const encodedSrc = normalizeAudioSrc(src);
        const audio = this.ensureAudioElement(src, encodedSrc, volume);

        if (audio.readyState >= 1) {
            this.applyStartPosition();
        } else {
            audio.currentTime = this.startAt;
        }

        this.watcher.start({
            getAudio: () => this.audio,
            shouldPlay: () => this.shouldPlay,
            getLoopStart: () => this.loopStart,
            getLoopEnd: () => this.loopEnd,
        });

        void audio.play().catch(() => {
            this.scheduleAutoplayResume();
        });
    }

    stop(): void {
        this.shouldPlay = false;
        this.clearAutoplayListeners();
        this.watcher.stop();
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