import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Queue } from "effect";
import { GameAudio } from "../src/audio";
import { CLOCK_START_MINUTES } from "../src/config";
import { Display } from "../src/display";
import { Frames } from "../src/frames";
import { runGameLoop } from "../src/game-loop";
import { Controls } from "../src/input";
import { LaunchOptions, parseLaunchOptions } from "../src/launch-options";
import { emptyInput } from "../src/state";
import type { Input, Screen, SoundCue } from "../src/state";

interface Shown {
  readonly screen: Screen;
  readonly level: number;
  readonly minutes: number;
  readonly now: number;
  readonly locked: boolean;
}

const startLoop = Effect.fn("Test.startLoop")(function* (search: string) {
  const ticks = yield* Queue.unbounded<number>();
  const inputs = yield* Queue.unbounded<Input>();
  const shown = yield* Queue.unbounded<Shown>();
  const played: Array<SoundCue> = [];

  const testLayer = Layer.mergeAll(
    Layer.succeed(LaunchOptions, parseLaunchOptions(search)),
    Layer.succeed(Frames, { next: () => Queue.take(ticks) }),
    Layer.succeed(Controls, {
      poll: () => Queue.take(inputs),
      isLocked: () => Effect.succeed(true),
    }),
    Layer.succeed(GameAudio, {
      resume: () => Effect.void,
      play: ({ cue }) =>
        Effect.sync(() => {
          played.push(cue);
        }),
      score: () => Effect.void,
    }),
    Layer.succeed(Display, {
      present: (game, view) =>
        Queue.offer(shown, {
          screen: game.screen,
          level: game.levelIndex,
          minutes: game.minutes,
          ...view,
        }),
    }),
  );

  yield* runGameLoop().pipe(Effect.provide(testLayer), Effect.forkScoped);
  yield* Queue.offer(ticks, 0);

  const frame = Effect.fn("Test.frame")(function* (now: number, input: Partial<Input>) {
    yield* Queue.offer(inputs, { ...emptyInput(), ...input });
    yield* Queue.offer(ticks, now);

    return yield* Queue.take(shown);
  });

  return { frame, played };
});

describe("launch options", () => {
  it("reads the level and clock and clamps the level", () => {
    expect(parseLaunchOptions("?level=2&clock=19:45")).toEqual({
      startLevel: 1,
      startMinutes: 19 * 60 + 45,
    });
    expect(parseLaunchOptions("?level=99").startLevel).toBe(4);
    expect(parseLaunchOptions("?level=x&clock=soon")).toEqual({
      startLevel: 0,
      startMinutes: CLOCK_START_MINUTES,
    });
  });
});

describe("game loop", () => {
  it.effect("starts on the requested level and presents each frame", () =>
    Effect.gen(function* () {
      const { frame } = yield* startLoop("?level=2");
      expect(yield* frame(16, {})).toMatchObject({ screen: "title", now: 16, locked: true });
      expect(yield* frame(32, { start: true })).toMatchObject({ screen: "playing", level: 1 });
    }),
  );

  it.effect("caps a long frame at 50 ms of game time", () =>
    Effect.gen(function* () {
      const { frame } = yield* startLoop("");
      const before = yield* frame(16, { start: true });
      const after = yield* frame(10_016, {});
      expect(after.minutes - before.minutes).toBeCloseTo(0.05);
    }),
  );

  it.effect("plays each sound cue once", () =>
    Effect.gen(function* () {
      const { frame, played } = yield* startLoop("");
      yield* frame(16, { start: true });
      yield* frame(32, { fire: true });
      yield* frame(48, {});
      expect(played).toEqual(["banner", "phone", "stapler"]);
    }),
  );
});
