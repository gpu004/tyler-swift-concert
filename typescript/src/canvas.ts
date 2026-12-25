import { Context, Effect, Layer, Schema } from "effect";
import { SCREEN_HEIGHT, SCREEN_WIDTH } from "./config";

export class CanvasUnavailable extends Schema.TaggedError<CanvasUnavailable>()(
  "GameCanvas.Unavailable",
  {
    reason: Schema.String,
  },
) {}

export interface Interface {
  readonly element: HTMLCanvasElement;
  readonly screen: CanvasRenderingContext2D;
}

export class GameCanvas extends Context.Service<GameCanvas, Interface>()("GameCanvas.Service") {}

const no2d = (): CanvasUnavailable =>
  new CanvasUnavailable({ reason: "2D canvas is not available" });

export const offscreenCanvas = Effect.fn("GameCanvas.offscreen")(function* (
  width: number,
  height: number,
) {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d", { willReadFrequently: true });

  if (context === null) {
    return yield* no2d();
  }

  return { canvas, context };
});

export const canvasLayer = (id: string): Layer.Layer<GameCanvas, CanvasUnavailable> =>
  Layer.effect(
    GameCanvas,
    Effect.gen(function* () {
      const element = document.querySelector<HTMLCanvasElement>(`canvas#${id}`);

      if (element === null) {
        return yield* new CanvasUnavailable({ reason: `Missing canvas #${id}` });
      }

      element.width = SCREEN_WIDTH;
      element.height = SCREEN_HEIGHT;
      const screen = element.getContext("2d");

      if (screen === null) {
        return yield* no2d();
      }

      return GameCanvas.of({ element, screen });
    }),
  );
