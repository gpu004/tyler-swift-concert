import { Effect, Ref } from "effect";
import { GameAudio } from "./audio";
import { MAX_FRAME_SECONDS } from "./config";
import { Display } from "./display";
import { Frames } from "./frames";
import { createGame, update } from "./game";
import { Controls } from "./input";
import { LaunchOptions } from "./launch-options";

export const runGameLoop = Effect.fn("GameLoop.run")(function* () {
  const options = yield* LaunchOptions;
  const frames = yield* Frames;
  const controls = yield* Controls;
  const audio = yield* GameAudio;
  const display = yield* Display;
  const game = createGame(options.startLevel, options.startMinutes);
  const last = yield* Ref.make(yield* frames.next());

  const frame = Effect.gen(function* () {
    const now = yield* frames.next();
    const previous = yield* Ref.getAndSet(last, now);
    const input = yield* controls.poll();
    update(game, input, Math.min(MAX_FRAME_SECONDS, (now - previous) / 1000));

    for (const sound of game.sounds) {
      yield* audio.play(sound, game);
    }

    game.sounds.length = 0;
    yield* audio.score(game);
    yield* display.present(game, { now, locked: yield* controls.isLocked() });
  });

  return yield* Effect.forever(frame, { disableYield: true });
});
