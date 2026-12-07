import type { Scene } from "../scene/Scene";
import { EventBus } from "./EventBus";
import { Renderer } from "../graphics/Renderer";
import { InputManager } from "../input/InputManager";
import type { BattleStateEventPayload } from "@/game/scenes/battle-scene/BattleSceneCore";
import type { SimulatorRequest } from "@/game/battle/pokemonShowdownSimulator";

export type BattleAudioEvent =
    | { kind: "hit"; effectiveness: number }
    | { kind: "move"; moveId: string };

export type TestConfirmEvent = { x: number; y: number };

export type EngineEvents = {
    "battle:audio": BattleAudioEvent;
    "test:confirm": TestConfirmEvent;
    "battle:state": BattleStateEventPayload;
    "battle:remote-request": SimulatorRequest;
    "battle:manual-switch-request": Record<string, boolean>;
    [eventName: string]:
        | BattleStateEventPayload
        | SimulatorRequest
        | BattleAudioEvent
        | TestConfirmEvent
        | Record<string, boolean>;
};

const INVALID_RAF_ID = -1;
const FIXED_STEP_MS = 1000 / 60;
const MAX_FRAME_DELTA_MS = 100;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasDestroyMethod(scene: unknown): scene is { destroy: () => void } {
    if (!isRecord(scene)) {
        return false;
    }
    return typeof scene.destroy === "function";
}

function hasInitMethod(scene: unknown): scene is { init: () => Promise<void> | void } {
    if (!isRecord(scene)) {
        return false;
    }
    return typeof scene.init === "function";
}

function hasUpdateMethod(scene: unknown): scene is { update: (dt: number) => void } {
    if (!isRecord(scene)) {
        return false;
    }
    return typeof scene.update === "function";
}

function hasRenderMethod(
    scene: unknown
): scene is { render: (ctx: CanvasRenderingContext2D) => void } {
    if (!isRecord(scene)) {
        return false;
    }
    return typeof scene.render === "function";
}

function hasWindowGlobal(): boolean {
    return typeof window !== "undefined";
}

function toFiniteNumber(value: unknown, fallback: number): number {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export class Engine {
    private canvas: HTMLCanvasElement;
    private ctx: CanvasRenderingContext2D;
    private hasCurrentScene = false;
    private currentScene: Scene;
    private rafId: number = INVALID_RAF_ID;
    private lastTime = 0;
    private accumulator = 0;
    private readonly fixedStep = FIXED_STEP_MS;

    public readonly events = new EventBus<EngineEvents>();
    public readonly renderer: Renderer;
    public readonly input = new InputManager();

    get canvasElement(): HTMLCanvasElement {
        return this.canvas;
    }

    constructor(canvas: HTMLCanvasElement) {
        this.canvas = canvas;
        const context = canvas.getContext("2d");
        if (!context) {
            throw new Error(
                "Não foi possível inicializar o contexto 2D do canvas."
            );
        }
        this.ctx = context;
        this.renderer = new Renderer(this.ctx);
        this.currentScene = {} as Scene;
    }

    private destroyActiveScene(): void {
        if (!this.hasCurrentScene) {
            return;
        }
        if (hasDestroyMethod(this.currentScene)) {
            this.currentScene.destroy();
        }
        this.hasCurrentScene = false;
        this.currentScene = {} as Scene;
    }

    async setScene(scene: Scene): Promise<void> {
        this.destroyActiveScene();
        this.currentScene = scene;
        this.hasCurrentScene = true;
        this.accumulator = 0;

        if (hasInitMethod(this.currentScene)) {
            await this.currentScene.init();
        }
    }

    start(): void {
        if (this.rafId !== INVALID_RAF_ID) {
            return;
        }

        if (hasWindowGlobal()) {
            this.input.attach(window);
        }

        this.lastTime = performance.now();

        const loop = (now: number): void => {
            const safeNow = toFiniteNumber(now, this.lastTime);
            const rawDelta = safeNow - this.lastTime;
            const frameDelta = Math.max(
                0,
                Math.min(toFiniteNumber(rawDelta, 0), MAX_FRAME_DELTA_MS)
            );

            this.lastTime = safeNow;
            this.accumulator += frameDelta;

            while (this.accumulator >= this.fixedStep) {
                if (this.hasCurrentScene && hasUpdateMethod(this.currentScene)) {
                    this.currentScene.update(this.fixedStep / 1000);
                }
                this.input.endFrame();
                this.accumulator -= this.fixedStep;
            }

            const canvasWidth = Math.max(0, toFiniteNumber(this.canvas.width, 0));
            const canvasHeight = Math.max(0, toFiniteNumber(this.canvas.height, 0));
            this.ctx.clearRect(0, 0, canvasWidth, canvasHeight);

            if (this.hasCurrentScene && hasRenderMethod(this.currentScene)) {
                this.currentScene.render(this.ctx);
            }

            this.rafId = requestAnimationFrame(loop);
        };

        this.rafId = requestAnimationFrame(loop);
    }

    stop(): void {
        if (this.rafId !== INVALID_RAF_ID) {
            cancelAnimationFrame(this.rafId);
            this.rafId = INVALID_RAF_ID;
        }

        if (hasWindowGlobal()) {
            this.input.detach(window);
        }

        this.destroyActiveScene();
    }
}