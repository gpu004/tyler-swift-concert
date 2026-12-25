import { Context, Effect, Layer, Option, Ref, Schema } from "effect";
import { CLOCK_WARNING_MINUTES } from "./config";
import { CENTERED, playCue } from "./cues";
import type { Placement } from "./cues";
import { createDesk } from "./desk";
import type { Desk } from "./desk";
import { minutesLeft } from "./game";
import { playStep, STEP_SECONDS } from "./music";
import type { Intensity } from "./music";
import type { Game, Sound, SoundCue } from "./state";
import { hasLineOfSight } from "./world";

const LOOKAHEAD_SECONDS = 0.12;
const REPEAT_GAP = 0.03;
const BUSY_WINDOW = 0.12;
const BUSY_SOUNDS = 9;
const HEARTBEAT_STEPS = 8;
const HURRY_MINUTES = 40;

const MINOR_CUES: ReadonlySet<SoundCue> = new Set([
  "hit",
  "bark",
  "memo",
  "door",
  "dizzy",
  "thud",
  "pickup",
]);

const placementOf = (game: Game, { at }: Sound): Placement => {
  if (at === null) {
    return CENTERED;
  }

  const { player } = game;
  const offsetX = at.x - player.x;
  const offsetY = at.y - player.y;
  const distance = Math.hypot(offsetX, offsetY);
  const side =
    (-offsetX * Math.sin(player.angle) + offsetY * Math.cos(player.angle)) / (distance + 1);

  return {
    pan: Math.max(-0.85, Math.min(0.85, side)),
    level: 1 / (1 + Math.max(0, distance - 1.5) * 0.16),
    muffled: distance > 0.5 && !hasLineOfSight(game, player, at),
  };
};

const intensityOf = (game: Game): Intensity => {
  if (game.screen === "won") {
    return 3;
  }

  if (game.screen !== "playing") {
    return 0;
  }

  if (game.encoreTimer > 0 || game.party || minutesLeft(game) < CLOCK_WARNING_MINUTES) {
    return 3;
  }

  const busy = game.combo >= 3 || game.elevatorCalled || game.level.exitName !== "elevator";

  return busy || minutesLeft(game) < HURRY_MINUTES ? 2 : 1;
};

const brightnessOf = (game: Game): number => {
  if (game.screen === "lost" || game.screen === "paused") {
    return 500;
  }

  return intensityOf(game) === 1 ? 4200 : 11_000;
};

export class AudioUnavailable extends Schema.TaggedError<AudioUnavailable>()(
  "GameAudio.Unavailable",
  {
    cause: Schema.Defect(),
  },
) {}

export interface Interface {
  readonly resume: () => Effect.Effect<void, AudioUnavailable>;
  readonly play: (sound: Sound, game: Game) => Effect.Effect<void>;
  readonly score: (game: Game) => Effect.Effect<void>;
}

export class GameAudio extends Context.Service<GameAudio, Interface>()("GameAudio.Service") {}

interface Speaker {
  readonly context: AudioContext;
  readonly desk: Desk;
}

const createSpeaker = (): Speaker => {
  const context = new AudioContext({ latencyHint: "interactive" });

  return { context, desk: createDesk(context) };
};

export const audioLayer = Layer.effect(
  GameAudio,
  Effect.gen(function* () {
    let step = 0;
    let nextStepAt = 0;
    let recent: Array<number> = [];
    const lastPlayed = new Map<SoundCue, number>();
    const opened = yield* Ref.make(Option.none<Speaker>());

    yield* Effect.addFinalizer(() =>
      Effect.flatMap(
        Ref.get(opened),
        Option.match({
          onNone: () => Effect.void,
          onSome: ({ context }) => Effect.promise(() => context.close()),
        }),
      ),
    );

    const open = Effect.gen(function* () {
      const current = yield* Ref.get(opened);

      if (Option.isSome(current)) {
        return current.value;
      }

      const speaker = yield* Effect.try({
        try: createSpeaker,
        catch: (cause) => new AudioUnavailable({ cause }),
      });

      yield* Ref.set(opened, Option.some(speaker));

      return speaker;
    });

    const resume = Effect.fn("GameAudio.resume")(function* () {
      const { context } = yield* open;

      if (context.state === "running") {
        return;
      }

      yield* Effect.tryPromise({
        try: () => context.resume(),
        catch: (cause) => new AudioUnavailable({ cause }),
      });
    });

    const hasRoomFor = (cue: SoundCue, now: number): boolean => {
      recent = recent.filter((time) => time > now - BUSY_WINDOW);
      const repeated = (lastPlayed.get(cue) ?? Number.NEGATIVE_INFINITY) > now - REPEAT_GAP;

      if (repeated || (recent.length >= BUSY_SOUNDS && MINOR_CUES.has(cue))) {
        return false;
      }

      recent.push(now);
      lastPlayed.set(cue, now);

      return true;
    };

    const play = Effect.fn("GameAudio.play")(function* (sound: Sound, game: Game) {
      const current = yield* Ref.get(opened);

      if (Option.isNone(current)) {
        return;
      }

      const { desk } = current.value;
      const now = desk.context.currentTime;

      if (hasRoomFor(sound.cue, now)) {
        playCue(desk, sound.cue, now, placementOf(game, sound));
      }
    });

    const score = Effect.fn("GameAudio.score")(function* (game: Game) {
      const current = yield* Ref.get(opened);

      if (Option.isNone(current)) {
        return;
      }

      const { desk } = current.value;
      const now = desk.context.currentTime;
      desk.tone.frequency.setTargetAtTime(brightnessOf(game), now, 0.15);

      if (nextStepAt < now - 0.2) {
        nextStepAt = now;
      }

      while (nextStepAt < now + LOOKAHEAD_SECONDS) {
        const boss = game.level.exitName !== "elevator" && game.screen !== "won";
        playStep(desk, step, nextStepAt, intensityOf(game), boss);
        const failing = game.screen === "playing" && game.player.health <= 30;

        if (failing && step % HEARTBEAT_STEPS === 0) {
          playCue(desk, "heartbeat", nextStepAt, CENTERED);
        }

        nextStepAt += STEP_SECONDS;
        step += 1;
      }
    });

    return GameAudio.of({ resume, play, score });
  }),
);
