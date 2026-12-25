import { Context, Effect, Layer } from "effect";
import { Assets } from "./assets";
import { GameCanvas, offscreenCanvas } from "./canvas";
import { SCREEN_WIDTH, STATUS_BAR_TOP, VIEW_HEIGHT, VIEW_WIDTH } from "./config";
import { formatClock } from "./game";
import { drawPlayHud, drawScreen } from "./hud";
import { createFrame, renderView } from "./render";
import type { Game } from "./state";

export interface View {
  readonly now: number;
  readonly locked: boolean;
}

export interface Interface {
  readonly present: (game: Game, view: View) => Effect.Effect<void>;
}

export class Display extends Context.Service<Display, Interface>()("Display.Service") {}

export const displayLayer = Layer.effect(
  Display,
  Effect.gen(function* () {
    const { element, screen } = yield* GameCanvas;
    const assets = yield* Assets;
    const view = yield* offscreenCanvas(VIEW_WIDTH, VIEW_HEIGHT);
    const image = new ImageData(VIEW_WIDTH, VIEW_HEIGHT);
    const frame = createFrame(new Uint32Array(image.data.buffer));

    const publish = (name: string, value: string): void => {
      if (element.dataset[name] !== value) {
        element.dataset[name] = value;
      }
    };

    const present = (game: Game, { now, locked }: View): Effect.Effect<void> =>
      Effect.sync(() => {
        if (game.screen === "playing" || game.screen === "paused") {
          renderView(game, assets, frame);
          view.context.putImageData(image, 0, 0);
          screen.imageSmoothingEnabled = false;
          screen.drawImage(view.canvas, 0, 0, SCREEN_WIDTH, STATUS_BAR_TOP);
          drawPlayHud(screen, game, locked, now);
        }

        drawScreen(screen, game, now);
        publish("screen", game.screen);
        publish("clock", formatClock(game.minutes));
        publish("kills", `${game.kills}`);
      });

    return Display.of({ present });
  }),
);
