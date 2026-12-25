import { Effect, Layer } from "effect";
import { assetsLayer } from "../src/assets";
import { audioLayer } from "../src/audio";
import { canvasLayer } from "../src/canvas";
import { Display, displayLayer } from "../src/display";
import { framesLayer } from "../src/frames";
import { emptyInput } from "../src/state";
import type { Game } from "../src/state";
import { runGameLoop } from "../src/game-loop";
import { Controls } from "../src/input";
import { launchOptionsLayer } from "../src/launch-options";
import { playBot } from "../test/bot";
let current: Game | null = null;
const BotDisplay = Layer.effect(Display, Effect.gen(function* () {
  const display = yield* Display;
  return Display.of({ present: (game: Game, view) => { current = game; return display.present(game, view); } });
})).pipe(Layer.provide(displayLayer), Layer.provide(assetsLayer));
const BotControls = Layer.succeed(Controls, Controls.of({
  poll: () => Effect.sync(() => current === null ? emptyInput() : current.screen === "playing" ? playBot(current) : { ...emptyInput(), start: current.screen === "title" }),
  isLocked: () => Effect.succeed(true),
}));
const AppLayer = Layer.mergeAll(BotControls, BotDisplay).pipe(Layer.provide(canvasLayer("game")), Layer.provideMerge(audioLayer), Layer.provideMerge(Layer.mergeAll(framesLayer, launchOptionsLayer)));
Effect.runFork(runGameLoop().pipe(Effect.provide(AppLayer)));
