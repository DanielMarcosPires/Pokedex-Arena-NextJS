export function easeOutCubic(t: number): number {
    return 1 - Math.pow(1 - t, 3);
}

export function easeInOutCubic(t: number): number {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export interface VignetteTimeline {
    openProgress: number;
    easedOpen: number;
    slideOffset: number;
    sideSlideIn: number;
    pulse: number;
    flashAlpha: number;
}

export function computeVignetteTimeline(params: {
    width: number;
    height: number;
    elapsed: number;
    duration: number;
}): VignetteTimeline {
    const { width, height, elapsed, duration } = params;

    const openDuration = 0.7;
    const openStart = Math.max(0, duration - openDuration);
    const openProgress =
        elapsed > openStart ? Math.min(1, (elapsed - openStart) / openDuration) : 0;

    const easedOpen = easeInOutCubic(openProgress);
    const slideOffset = easedOpen * (height * 0.56);

    const enterProgress = Math.min(1, elapsed / 0.45);
    const enterEase = easeOutCubic(enterProgress);
    const sideSlideIn = (1 - enterEase) * (width * 0.35);

    const pulse = 1 + Math.sin(elapsed * 8) * 0.06;

    const flashAlpha =
        openProgress > 0 && openProgress < 0.35
            ? Math.sin((openProgress / 0.35) * Math.PI) * 0.35
            : 0;

    return {
        openProgress,
        easedOpen,
        slideOffset,
        sideSlideIn,
        pulse,
        flashAlpha,
    };
}