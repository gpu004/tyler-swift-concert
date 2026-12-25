import { Context, Effect, Layer, Option, Ref, Schema } from "effect";
import { CLOCK_WARNING_MINUTES } from "./config";
import { minutesLeft } from "./game";
import type { Game, SoundCue } from "./state";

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
  confetti: [
    { wave: "sawtooth", from: 220, to: 40, seconds: 0.3, volume: 0.2 },
    { wave: "square", from: 1400, to: 300, seconds: 0.25, volume: 0.06 },
  ],
  dash: [{ wave: "sawtooth", from: 140, to: 620, seconds: 0.18, volume: 0.09 }],
  encore: [
    { wave: "square", from: 440, to: 880, seconds: 0.25, volume: 0.1 },
    { wave: "square", from: 554, to: 1108, seconds: 0.35, volume: 0.1 },
    { wave: "square", from: 659, to: 1318, seconds: 0.6, volume: 0.1 },
  ],
  explosion: [
    { wave: "sawtooth", from: 130, to: 25, seconds: 0.6, volume: 0.28 },
    { wave: "square", from: 80, to: 20, seconds: 0.7, volume: 0.2 },
  ],
  alarm: [
    { wave: "square", from: 740, to: 740, seconds: 0.12, volume: 0.07 },
    { wave: "square", from: 587, to: 587, seconds: 0.12, volume: 0.07 },
    { wave: "square", from: 740, to: 740, seconds: 0.12, volume: 0.07 },
    { wave: "square", from: 587, to: 587, seconds: 0.2, volume: 0.07 },
  ],
  combo: [
    { wave: "triangle", from: 880, to: 1320, seconds: 0.12, volume: 0.14 },
    { wave: "triangle", from: 1320, to: 1760, seconds: 0.18, volume: 0.14 },
  ],
  secret: [
    { wave: "triangle", from: 784, to: 784, seconds: 0.12, volume: 0.14 },
    { wave: "triangle", from: 988, to: 988, seconds: 0.12, volume: 0.14 },
    { wave: "triangle", from: 1175, to: 1175, seconds: 0.12, volume: 0.14 },
    { wave: "triangle", from: 1568, to: 1568, seconds: 0.4, volume: 0.14 },
  ],
  meow: [
    { wave: "sawtooth", from: 500, to: 900, seconds: 0.16, volume: 0.07 },
    { wave: "sawtooth", from: 900, to: 420, seconds: 0.4, volume: 0.07 },
  ],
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

const NOISY_CUES: ReadonlyMap<SoundCue, number> = new Map([
  ["stapler", 0.04],
  ["confetti", 0.25],
  ["explosion", 0.7],
  ["dash", 0.15],
]);

const STEP_SECONDS = 60 / 132 / 4;
const LOOKAHEAD_SECONDS = 0.12;

const BASS = [45, 45, 41, 41, 48, 48, 43, 43];

const CHORDS = [
  [57, 60, 64],
  [57, 60, 65],
  [55, 60, 64],
  [55, 59, 62],
] as const;

const MELODY = [
  76, 0, 0, 74, 0, 72, 0, 74, 76, 0, 79, 0, 76, 0, 0, 0, 77, 0, 0, 76, 0, 74, 0, 72, 69, 0, 72, 0,
  74, 0, 0, 0, 72, 0, 0, 74, 0, 76, 0, 79, 81, 0, 79, 0, 76, 0, 0, 0, 74, 0, 74, 0, 76, 0, 74, 0,
  71, 0, 67, 0, 71, 0, 74, 0,
];

const frequency = (note: number): number => 440 * 2 ** ((note - 69) / 12);

const intensityOf = (game: Game): number => {
  if (game.screen !== "playing") {
    return game.screen === "won" ? 3 : 0;
  }

  if (game.encoreTimer > 0 || game.party) {
    return 3;
  }

  return game.combo >= 3 || minutesLeft(game) < CLOCK_WARNING_MINUTES ? 2 : 1;
};

const playTone = (audio: AudioContext, tone: Tone, start: number): void => {
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = tone.wave;
  oscillator.frequency.setValueAtTime(tone.from, start);
  oscillator.frequency.exponentialRampToValueAtTime(tone.to, start + tone.seconds);
  gain.gain.setValueAtTime(tone.volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.seconds);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(start);
  oscillator.stop(start + tone.seconds);
};

const playNote = (
  audio: AudioContext,
  wave: OscillatorType,
  note: number,
  start: number,
  seconds: number,
  volume: number,
): void => {
  const pitch = frequency(note);
  playTone(audio, { wave, from: pitch, to: pitch, seconds, volume }, start);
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
  readonly score: (game: Game) => Effect.Effect<void>;
}

export class GameAudio extends Context.Service<GameAudio, Interface>()("GameAudio.Service") {}

interface Speaker {
  readonly context: AudioContext;
  readonly noise: AudioBuffer;
}

const createSpeaker = (): Speaker => {
  const context = new AudioContext();
  const noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = noise.getChannelData(0);

  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = Math.random() * 2 - 1;
  }

  return { context, noise };
};

const playNoise = (
  { context: audio, noise }: Speaker,
  start: number,
  seconds: number,
  volume: number,
  cutoff: number,
): void => {
  const source = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const gain = audio.createGain();
  source.buffer = noise;
  filter.type = cutoff > 4000 ? "highpass" : "lowpass";
  filter.frequency.value = cutoff;
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start(start, Math.random() * 0.2);
  source.stop(start + seconds);
};

const playStep = (speaker: Speaker, step: number, start: number, intensity: number): void => {
  const audio = speaker.context;
  const beat = step % 16;
  const bar = Math.floor(step / 16) % 4;

  if (beat % 4 === 0) {
    playTone(audio, { wave: "sine", from: 150, to: 42, seconds: 0.16, volume: 0.26 }, start);
  }

  if (beat % 2 === 0) {
    const root = BASS[bar * 2 + Math.floor(beat / 8)] ?? 45;
    playNote(audio, "sawtooth", beat % 4 === 2 ? root + 12 : root, start, 0.13, 0.055);
  }

  if (intensity >= 2) {
    const chord = CHORDS[bar] ?? CHORDS[0];
    playNote(audio, "square", (chord[step % 3] ?? 57) + 12, start, 0.09, 0.02);
    playNoise(speaker, start, 0.04, beat % 4 === 2 ? 0.07 : 0.03, 7000);
  }

  if (beat === 4 || beat === 12) {
    playNoise(speaker, start, 0.12, 0.09, 2600);
  }

  const melody = MELODY[step % MELODY.length] ?? 0;

  if (melody > 0 && intensity >= 3) {
    playNote(audio, "square", melody, start, 0.2, 0.045);
  }
};

const schedule = (speaker: Speaker, cue: SoundCue): void => {
  const now = speaker.context.currentTime;

  for (const [index, tone] of TONES[cue].entries()) {
    playTone(speaker.context, tone, now + index * 0.07);
  }

  const crunch = NOISY_CUES.get(cue);

  if (crunch !== undefined) {
    playNoise(speaker, now, crunch, crunch > 0.1 ? 0.3 : 0.12, 2400);
  }
};

export const audioLayer = Layer.effect(
  GameAudio,
  Effect.gen(function* () {
    let step = 0;
    let nextStepAt = 0;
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

    const play = Effect.fn("GameAudio.play")(function* (cue: SoundCue) {
      const current = yield* Ref.get(opened);

      if (Option.isSome(current)) {
        schedule(current.value, cue);
      }
    });

    const score = Effect.fn("GameAudio.score")(function* (game: Game) {
      const current = yield* Ref.get(opened);
      const intensity = intensityOf(game);

      if (Option.isNone(current) || intensity === 0) {
        return;
      }

      const now = current.value.context.currentTime;

      if (nextStepAt < now - 0.2) {
        nextStepAt = now;
      }

      while (nextStepAt < now + LOOKAHEAD_SECONDS) {
        playStep(current.value, step, nextStepAt, intensity);
        nextStepAt += STEP_SECONDS;
        step += 1;
      }
    });

    return GameAudio.of({ resume, play, score });
  }),
);
