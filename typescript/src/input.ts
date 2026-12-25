import { Context, Effect, Layer, Schema } from "effect";
import { GameAudio } from "./audio";
import { GameCanvas } from "./canvas";
import type { Input } from "./game";

const MOUSE_SENSITIVITY = 0.0025;

export class PointerLockDenied extends Schema.TaggedError<PointerLockDenied>()(
  "Controls.PointerLockDenied",
  { cause: Schema.Defect() },
) {}

export interface Interface {
  readonly poll: () => Effect.Effect<Input>;
  readonly isLocked: () => Effect.Effect<boolean>;
}

export class Controls extends Context.Service<Controls, Interface>()("Controls.Service") {}

const axis = (
  keys: ReadonlySet<string>,
  positive: ReadonlyArray<string>,
  negative: ReadonlyArray<string>,
): number =>
  (positive.some((key) => keys.has(key)) ? 1 : 0) - (negative.some((key) => keys.has(key)) ? 1 : 0);

export const controlsLayer = Layer.effect(
  Controls,
  Effect.gen(function* () {
    const { element: canvas } = yield* GameCanvas;
    const audio = yield* GameAudio;
    const runFork = Effect.runForkWith(yield* Effect.context());

    const { signal } = yield* Effect.acquireRelease(
      Effect.sync(() => new AbortController()),
      (controller) =>
        Effect.sync(() => {
          controller.abort();
        }),
    );

    const held = new Set<string>();
    const pressed = new Set<string>();
    let mouseX = 0;
    let mouseDown = false;
    let clicked = false;
    let lostLock = false;

    const unlockAudio = audio
      .resume()
      .pipe(
        Effect.catchTag("GameAudio.Unavailable", (error) =>
          Effect.logWarning("controls.audio_unavailable", error),
        ),
      );

    const lockPointer = Effect.tryPromise({
      try: async () => canvas.requestPointerLock(),
      catch: (cause) => new PointerLockDenied({ cause }),
    }).pipe(
      Effect.catchTag("Controls.PointerLockDenied", (error) =>
        Effect.logWarning("controls.pointer_lock_denied", error),
      ),
    );

    window.addEventListener(
      "keydown",
      (event) => {
        if (!event.repeat) {
          pressed.add(event.code);
        }

        held.add(event.code);
        runFork(unlockAudio);

        if (event.code === "Space" || event.code.startsWith("Arrow")) {
          event.preventDefault();
        }
      },
      { signal },
    );

    window.addEventListener(
      "keyup",
      (event) => {
        held.delete(event.code);
      },
      { signal },
    );

    window.addEventListener(
      "blur",
      () => {
        held.clear();
        mouseDown = false;
      },
      { signal },
    );

    canvas.addEventListener(
      "mousedown",
      (event) => {
        runFork(unlockAudio);

        if (document.pointerLockElement !== canvas) {
          runFork(lockPointer);

          return;
        }

        if (event.button === 0) {
          mouseDown = true;
          clicked = true;
        }
      },
      { signal },
    );

    window.addEventListener(
      "mouseup",
      (event) => {
        if (event.button === 0) {
          mouseDown = false;
        }
      },
      { signal },
    );

    document.addEventListener(
      "mousemove",
      (event) => {
        if (document.pointerLockElement === canvas) {
          mouseX += event.movementX;
        }
      },
      { signal },
    );

    document.addEventListener(
      "pointerlockchange",
      () => {
        if (document.pointerLockElement !== canvas) {
          lostLock = true;
          mouseDown = false;
        }
      },
      { signal },
    );

    const takeInput = (): Input => {
      const input: Input = {
        forward: axis(held, ["KeyW", "ArrowUp"], ["KeyS", "ArrowDown"]),
        strafe: axis(held, ["KeyD"], ["KeyA"]),
        turn: axis(held, ["ArrowRight"], ["ArrowLeft"]),
        mouseTurn: mouseX * MOUSE_SENSITIVITY,
        run: held.has("ShiftLeft") || held.has("ShiftRight"),
        fire: held.has("Space") || pressed.has("Space") || mouseDown || clicked,
        use: pressed.has("KeyE"),
        start: pressed.has("Enter") || pressed.has("NumpadEnter"),
        pause: pressed.has("Escape") || pressed.has("KeyP") || lostLock,
      };

      pressed.clear();
      clicked = false;
      mouseX = 0;
      lostLock = false;

      return input;
    };

    return Controls.of({
      poll: () => Effect.sync(takeInput),
      isLocked: () => Effect.sync(() => document.pointerLockElement === canvas),
    });
  }),
);
