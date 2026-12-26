import { Effect, Layer, Result } from "effect";
import { assetsLayer } from "../src/assets";
import { GameAudio } from "../src/audio";
import { canvasLayer } from "../src/canvas";
import { Display, displayLayer } from "../src/display";
import { Frames } from "../src/frames";
import { runGameLoop } from "../src/game-loop";
import { Controls, controlsLayer } from "../src/input";
import { launchOptionsLayer } from "../src/launch-options";
import type { Game, Input } from "../src/state";
import { createWatcher } from "./checks";
import type { CheckName } from "./checks";
import { nextInput, parseCommand } from "./commands";
import type { Command } from "./commands";
import { describeGame } from "./describe";
import { frameSeconds, frameTime, recordFindings } from "./session";
import type { FoundAt } from "./session";

declare global {
  interface Window {
    playtest: (commands: ReadonlyArray<string>) => Promise<string>;
  }
}

const fps = Number(new URLSearchParams(window.location.search).get("fps") ?? "60");
const findings = new Map<CheckName, FoundAt>();
const watch = createWatcher();
let planned: Input | null = null;
let startedAt = 0;
const work: Array<number> = [];
let sounds: Array<string> = [];
let frame = 0;
let shown: Game | null = null;
let crash: string | null = null;
let deliver: (now: number) => void = () => undefined;
let ready = Promise.withResolvers<void>();

const SteppedFrames = Layer.succeed(
  Frames,
  Frames.of({
    next: () =>
      Effect.callback<number>((resume) => {
        deliver = (now) => {
          resume(Effect.succeed(now));
        };

        ready.resolve();
      }),
  }),
);

const RecordedAudio = Layer.succeed(
  GameAudio,
  GameAudio.of({
    resume: () => Effect.void,
    score: () => Effect.void,
    play: ({ cue }) =>
      Effect.sync(() => {
        sounds.push(`${cue}@${frame}`);
      }),
  }),
);

const WatchedDisplay = Layer.effect(
  Display,
  Effect.gen(function* () {
    const display = yield* Display;

    return Display.of({
      present: (game, view) =>
        display.present(game, view).pipe(
          Effect.tap(() =>
            Effect.sync(() => {
              work.push(performance.now() - startedAt);
              shown = game;
              recordFindings(findings, watch(game, frameSeconds(frame, fps)), frame);
            }),
          ),
        ),
    });
  }),
).pipe(Layer.provide(displayLayer.pipe(Layer.provide(assetsLayer))));

const PlannedControls = Layer.effect(
  Controls,
  Effect.gen(function* () {
    const controls = yield* Controls;

    return Controls.of({
      isLocked: () => Effect.succeed(true),
      poll: () =>
        controls.poll().pipe(
          Effect.map((input) => {
            startedAt = performance.now();

            return planned ?? input;
          }),
        ),
    });
  }),
).pipe(Layer.provide(controlsLayer));

const AppLayer = Layer.mergeAll(PlannedControls, WatchedDisplay).pipe(
  Layer.provide(canvasLayer("game")),
  Layer.provideMerge(Layer.mergeAll(RecordedAudio, SteppedFrames, launchOptionsLayer)),
);

Effect.runFork(
  runGameLoop().pipe(
    Effect.provide(AppLayer),
    Effect.tapCause((cause) =>
      Effect.sync(() => {
        crash = String(cause);
        ready.resolve();
      }),
    ),
  ),
);

const advance = Effect.fn("Playtest.advance")(function* () {
  const next = Promise.withResolvers<void>();
  ready = next;
  deliver(frameTime(frame, fps));
  yield* Effect.promise(() => next.promise);
});

const boot = Effect.gen(function* () {
  yield* Effect.promise(() => ready.promise);
  yield* advance();
  frame += 1;
  yield* advance();
});

const booted = Effect.runPromise(boot);

const play = Effect.fn("Playtest.play")(function* (command: Command, game: Game) {
  for (let elapsed = 0; ; elapsed += 1) {
    const input = nextInput(command, game, elapsed, frameSeconds(frame + 1, fps));

    if (input === null || crash !== null) {
      return;
    }

    planned = input;
    frame += 1;
    yield* advance();
  }
});

const percentile = (share: number): string => {
  const sorted = work.toSorted((left, right) => left - right);

  return (sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0).toFixed(1);
};

const report = (game: Game): string =>
  [
    `frame ${frame}`,
    crash === null ? describeGame(game) : `CRASHED: ${crash}`,
    `frame work: median ${percentile(0.5)} ms, p99 ${percentile(0.99)} ms over ${work.length} frames`,
    `sounds: ${sounds.slice(-12).join(" ") || "none"}`,
    ...[...findings.values()].map(
      (finding) => `FINDING ${finding.check} at frame ${finding.frame}: ${finding.detail}`,
    ),
  ].join("\n");

window.playtest = async (sources) => {
  await booted;
  const commands = Result.all(sources.map(parseCommand));

  if (Result.isFailure(commands)) {
    return `Unknown command: ${commands.failure.command}`;
  }

  if (shown === null) {
    return `CRASHED: ${crash ?? "nothing was drawn"}`;
  }

  sounds = [];
  work.length = 0;

  const game = shown;

  await Effect.runPromise(
    Effect.forEach(commands.success, (command) => play(command, game), { discard: true }),
  );

  return report(game);
};
