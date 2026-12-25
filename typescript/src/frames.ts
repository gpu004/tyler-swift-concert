import { Context, Effect, Layer } from "effect";

export interface Interface {
  readonly next: () => Effect.Effect<number>;
}

export class Frames extends Context.Service<Frames, Interface>()("Frames.Service") {}

export const framesLayer = Layer.succeed(
  Frames,
  Frames.of({
    next: () =>
      Effect.callback<number>((resume) => {
        const handle = window.requestAnimationFrame((now) => {
          resume(Effect.succeed(now));
        });

        return Effect.sync(() => {
          window.cancelAnimationFrame(handle);
        });
      }),
  }),
);
