import { Effect, Layer } from "effect";
import { assetsLayer } from "./assets";
import { audioLayer } from "./audio";
import { canvasLayer } from "./canvas";
import { displayLayer } from "./display";
import { framesLayer } from "./frames";
import { runGameLoop } from "./game-loop";
import { controlsLayer } from "./input";
import { launchOptionsLayer } from "./launch-options";

const ScreenLayer = Layer.mergeAll(
  controlsLayer,
  displayLayer.pipe(Layer.provide(assetsLayer)),
).pipe(Layer.provide(canvasLayer("game")));

const AppLayer = ScreenLayer.pipe(
  Layer.provideMerge(audioLayer),
  Layer.provideMerge(Layer.mergeAll(framesLayer, launchOptionsLayer)),
);

const program = runGameLoop().pipe(
  Effect.provide(AppLayer),
  Effect.tapCause((cause) => Effect.logError("game.crashed", cause)),
);

Effect.runFork(program);
