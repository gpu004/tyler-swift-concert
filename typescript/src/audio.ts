import { Context, Effect, Layer, Option, Ref, Schema } from "effect";
import type { SoundCue } from "./game";

interface Tone {
  readonly wave: OscillatorType;
  readonly from: number;
  readonly to: number;
  readonly seconds: number;
  readonly volume: number;
}

const TONES: Readonly<Record<SoundCue, ReadonlyArray<Tone>>> = {
  stapler: [{ wave: "square", from: 900, to: 200, seconds: 0.08, volume: 0.12 }],
  keyboard: [{ wave: "triangle", from: 300, to: 120, seconds: 0.1, volume: 0.15 }],
  hit: [{ wave: "sawtooth", from: 400, to: 250, seconds: 0.08, volume: 0.1 }],
  enemyDown: [
    { wave: "sawtooth", from: 500, to: 80, seconds: 0.35, volume: 0.12 },
    { wave: "square", from: 250, to: 60, seconds: 0.35, volume: 0.06 },
  ],
  hurt: [{ wave: "sawtooth", from: 180, to: 90, seconds: 0.2, volume: 0.16 }],
  pickup: [
    { wave: "square", from: 660, to: 660, seconds: 0.07, volume: 0.08 },
    { wave: "square", from: 990, to: 990, seconds: 0.12, volume: 0.08 },
  ],
  door: [{ wave: "triangle", from: 120, to: 220, seconds: 0.45, volume: 0.12 }],
  denied: [{ wave: "square", from: 160, to: 150, seconds: 0.25, volume: 0.1 }],
  memo: [{ wave: "triangle", from: 1200, to: 500, seconds: 0.15, volume: 0.06 }],
  level: [
    { wave: "square", from: 523, to: 523, seconds: 0.15, volume: 0.08 },
    { wave: "square", from: 784, to: 784, seconds: 0.3, volume: 0.08 },
  ],
  win: [
    { wave: "square", from: 523, to: 1046, seconds: 0.9, volume: 0.09 },
    { wave: "triangle", from: 659, to: 1318, seconds: 0.9, volume: 0.09 },
  ],
  lose: [{ wave: "sawtooth", from: 300, to: 60, seconds: 1, volume: 0.12 }],
};

export class AudioUnavailable extends Schema.TaggedError<AudioUnavailable>()(
  "GameAudio.Unavailable",
  {
    cause: Schema.Defect(),
  },
) {}

export interface Interface {
  readonly resume: () => Effect.Effect<void, AudioUnavailable>;
  readonly play: (cue: SoundCue) => Effect.Effect<void>;
}

export class GameAudio extends Context.Service<GameAudio, Interface>()("GameAudio.Service") {}

const schedule = (context: AudioContext, cue: SoundCue): void => {
  const now = context.currentTime;

  for (const [index, tone] of TONES[cue].entries()) {
    const start = now + index * 0.07;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = tone.wave;
    oscillator.frequency.setValueAtTime(tone.from, start);
    oscillator.frequency.exponentialRampToValueAtTime(tone.to, start + tone.seconds);
    gain.gain.setValueAtTime(tone.volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.seconds);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + tone.seconds);
  }
};

export const audioLayer = Layer.effect(
  GameAudio,
  Effect.gen(function* () {
    const opened = yield* Ref.make(Option.none<AudioContext>());

    yield* Effect.addFinalizer(() =>
      Effect.flatMap(
        Ref.get(opened),
        Option.match({
          onNone: () => Effect.void,
          onSome: (context) => Effect.promise(() => context.close()),
        }),
      ),
    );

    const open = Effect.gen(function* () {
      const current = yield* Ref.get(opened);

      if (Option.isSome(current)) {
        return current.value;
      }

      const context = yield* Effect.try({
        try: () => new AudioContext(),
        catch: (cause) => new AudioUnavailable({ cause }),
      });

      yield* Ref.set(opened, Option.some(context));

      return context;
    });

    const resume = Effect.fn("GameAudio.resume")(function* () {
      const context = yield* open;

      if (context.state === "running") {
        return;
      }

      yield* Effect.tryPromise({
        try: () => context.resume(),
        catch: (cause) => new AudioUnavailable({ cause }),
      });
    });

    const play = Effect.fn("GameAudio.play")(function* (cue: SoundCue) {
      const current = yield* Ref.get(opened);

      if (Option.isSome(current)) {
        schedule(current.value, cue);
      }
    });

    return GameAudio.of({ resume, play });
  }),
);
