import { Context, Effect, Layer } from "effect";
import { Assets } from "./assets";
import type { Picture } from "./assets";
import { GameCanvas, offscreenCanvas } from "./canvas";
import { SCREEN_HEIGHT, SCREEN_WIDTH, VIEW_HEIGHT, VIEW_WIDTH } from "./config";
import { formatClock } from "./game";
import { drawPlayHud } from "./hud";
import { print } from "./palette";
import { drawScreen } from "./posters";
import { createFrame, renderView } from "./render";
import type { Game, Screen } from "./state";

export interface View {
  readonly now: number;
  readonly locked: boolean;
}

export interface Interface {
  readonly present: (game: Game, view: View) => Effect.Effect<void>;
}

export class Display extends Context.Service<Display, Interface>()("Display.Service") {}

const asCanvas = Effect.fn("Display.asCanvas")(function* (picture: Picture) {
  const { canvas, context } = yield* offscreenCanvas(picture.width, picture.height);
  const image = new ImageData(picture.width, picture.height);
  new Uint32Array(image.data.buffer).set(picture.pixels);
  context.putImageData(image, 0, 0);

  return canvas;
});

const SWAY_LIMIT = 16;
const SWAY_RATE = 0.2;

export const displayLayer = Layer.effect(
  Display,
  Effect.gen(function* () {
    const { element, screen } = yield* GameCanvas;
    const assets = yield* Assets;
    const { canvas, context } = yield* offscreenCanvas(VIEW_WIDTH, VIEW_HEIGHT);
    const image = new ImageData(VIEW_WIDTH, VIEW_HEIGHT);
    const frame = createFrame(new Uint32Array(image.data.buffer));
    const art = { flying: yield* asCanvas(assets.flying), boss: yield* asCanvas(assets.boss) };
    let shown: Screen = "title";
    let shownAt = 0;
    let sway = 0;
    let lastAngle = 0;

    const publish = (name: string, value: string): void => {
      if (element.dataset[name] !== value) {
        element.dataset[name] = value;
      }
    };

    const followTurn = (angle: number): void => {
      const target = Math.max(-SWAY_LIMIT, Math.min(SWAY_LIMIT, (lastAngle - angle) * 260));
      sway += (target - sway) * SWAY_RATE;
      lastAngle = angle;
    };

    const drawFloor = (game: Game, locked: boolean): void => {
      followTurn(game.player.angle);
      renderView(game, assets, frame, sway);
      context.putImageData(image, 0, 0);
      drawPlayHud(context, game, locked);
    };

    const drawPosterScreen = (game: Game, now: number): void => {
      drawScreen(context, game, art, now, (now - shownAt) / 1000);
      const printed = context.getImageData(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      print(new Uint32Array(printed.data.buffer), VIEW_WIDTH);
      context.putImageData(printed, 0, 0);
    };

    const present = (game: Game, { now, locked }: View): Effect.Effect<void> =>
      Effect.sync(() => {
        if (game.screen !== shown) {
          shown = game.screen;
          shownAt = now;
        }

        if (game.screen === "playing" || game.screen === "paused") {
          drawFloor(game, locked);
        }

        if (game.screen !== "playing") {
          drawPosterScreen(game, now);
        }

        screen.imageSmoothingEnabled = false;
        screen.drawImage(canvas, 0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
        publish("screen", game.screen);
        publish("clock", formatClock(game.minutes));
        publish("kills", `${game.kills}`);
      });

    return Display.of({ present });
  }),
);
