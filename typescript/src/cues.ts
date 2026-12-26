import { beep, duckMusic, hiss } from "./desk";
import type { Beep, Desk, Hiss } from "./desk";
import type { SoundCue } from "./state";

type Layer = { readonly delay?: number } & (
  | ({ readonly kind: "beep" } & Beep)
  | ({ readonly kind: "hiss" } & Hiss)
);

interface Cue {
  readonly layers: ReadonlyArray<Layer>;
  readonly room: number;
  readonly boost?: number;
  readonly duck?: readonly [depth: number, seconds: number];
}

const thump = (from: number, to: number, seconds: number, volume: number): Layer => ({
  kind: "beep",
  wave: "sine",
  from,
  to,
  seconds,
  volume,
});

const crack = (cutoff: number, seconds: number, volume: number, delay = 0): Layer => ({
  kind: "hiss",
  type: "bandpass",
  from: cutoff,
  to: cutoff * 0.4,
  q: 0.7,
  seconds,
  volume,
  delay,
});

const chime = (pitches: ReadonlyArray<number>, gap: number, seconds: number, volume: number) =>
  pitches.map((pitch, index): Layer => ({
    kind: "beep",
    wave: "triangle",
    from: pitch,
    to: pitch,
    seconds,
    volume,
    delay: index * gap,
  }));

const cheer = (volume: number, seconds: number): ReadonlyArray<Layer> => [
  { kind: "hiss", type: "bandpass", from: 700, to: 1100, q: 1.1, seconds, volume, attack: 0.18 },
  {
    kind: "hiss",
    type: "bandpass",
    from: 1700,
    to: 2300,
    q: 2.4,
    seconds: seconds * 0.8,
    volume: volume * 0.6,
    attack: 0.12,
  },
  ...[392, 523, 659].map((pitch, index): Layer => ({
    kind: "beep",
    wave: "sawtooth",
    from: pitch * 0.85,
    to: pitch * 1.15,
    seconds: seconds * 0.7,
    volume: volume * 0.09,
    attack: 0.1,
    cutoff: 1600,
    delay: index * 0.05,
  })),
];

const CUES: Readonly<Record<SoundCue, Cue>> = {
  stapler: {
    layers: [
      crack(3400, 0.035, 0.5),
      crack(1500, 0.05, 0.35, 0.018),
      thump(210, 80, 0.06, 0.4),
      { kind: "beep", wave: "square", from: 1900, to: 700, seconds: 0.02, volume: 0.09 },
    ],
    room: 0.08,
  },
  keyboard: {
    boost: 2,
    layers: [
      { kind: "hiss", type: "bandpass", from: 500, to: 1800, seconds: 0.12, volume: 0.25 },
      crack(2600, 0.05, 0.3, 0.07),
      crack(3300, 0.04, 0.2, 0.1),
    ],
    room: 0.1,
  },
  confetti: {
    layers: [
      thump(170, 34, 0.32, 1),
      crack(1100, 0.18, 0.9),
      { kind: "hiss", type: "highpass", from: 5000, to: 8000, seconds: 0.5, volume: 0.16 },
      ...chime([1568, 2093, 2637], 0.05, 0.12, 0.07),
    ],
    room: 0.35,
    duck: [0.45, 0.3],
  },
  dash: {
    boost: 2.2,
    layers: [
      { kind: "hiss", type: "bandpass", from: 400, to: 2600, q: 1.4, seconds: 0.2, volume: 0.5 },
      {
        kind: "beep",
        wave: "sawtooth",
        from: 90,
        to: 210,
        seconds: 0.16,
        volume: 0.12,
        cutoff: 900,
      },
    ],
    room: 0.1,
  },
  encore: {
    layers: [
      thump(120, 36, 0.5, 0.9),
      ...chime([523, 659, 784, 1047, 1319], 0.06, 0.5, 0.16),
      ...cheer(0.4, 1.8),
    ],
    room: 0.5,
    duck: [0.4, 0.5],
  },
  explosion: {
    layers: [
      thump(130, 24, 0.7, 1.1),
      crack(700, 0.45, 1),
      crack(2800, 0.09, 0.6),
      crack(1900, 0.3, 0.2, 0.18),
    ],
    room: 0.6,
    duck: [0.65, 0.6],
  },
  alarm: {
    boost: 2.2,
    layers: [740, 587, 740, 587].map((pitch, index): Layer => ({
      kind: "beep",
      wave: "square",
      from: pitch,
      to: pitch,
      seconds: 0.11,
      volume: 0.1,
      cutoff: 2600,
      delay: index * 0.12,
    })),
    room: 0.35,
  },
  combo: {
    boost: 1.7,
    layers: [...cheer(0.36, 1.1), ...chime([988, 1319], 0.07, 0.2, 0.12)],
    room: 0.3,
  },
  secret: { boost: 1.5, layers: chime([784, 988, 1175, 1568], 0.07, 0.35, 0.17), room: 0.5 },
  meow: {
    boost: 2,
    layers: [
      {
        kind: "beep",
        wave: "sawtooth",
        from: 520,
        to: 860,
        seconds: 0.16,
        volume: 0.1,
        cutoff: 2400,
      },
      {
        kind: "beep",
        wave: "sawtooth",
        from: 860,
        to: 430,
        seconds: 0.34,
        volume: 0.1,
        cutoff: 2000,
        delay: 0.15,
      },
    ],
    room: 0.2,
  },
  hit: { layers: [thump(330, 120, 0.06, 0.45), crack(1900, 0.04, 0.45)], room: 0.06 },
  enemyDown: {
    layers: [
      thump(190, 60, 0.18, 0.6),
      crack(900, 0.12, 0.4),
      {
        kind: "beep",
        wave: "sawtooth",
        from: 330,
        to: 110,
        seconds: 0.28,
        volume: 0.1,
        cutoff: 1300,
      },
    ],
    room: 0.2,
  },
  launch: {
    layers: [
      thump(185, 32, 0.42, 1.3),
      crack(1300, 0.13, 1.1),
      crack(4200, 0.04, 0.7),
      {
        kind: "hiss",
        type: "bandpass",
        from: 900,
        to: 3200,
        q: 2,
        seconds: 0.4,
        volume: 0.22,
        delay: 0.05,
      },
      {
        kind: "beep",
        wave: "sawtooth",
        from: 420,
        to: 1050,
        seconds: 0.32,
        volume: 0.09,
        cutoff: 2200,
        delay: 0.05,
      },
    ],
    room: 0.4,
    duck: [0.6, 0.35],
  },
  bowl: {
    layers: [
      thump(230, 45, 0.3, 1.15),
      crack(1800, 0.1, 1),
      crack(2900, 0.07, 0.5, 0.05),
      ...chime([1175, 1568], 0.05, 0.16, 0.12),
    ],
    room: 0.4,
    duck: [0.55, 0.3],
  },
  thud: { layers: [thump(120, 34, 0.24, 1), crack(420, 0.16, 0.7)], room: 0.3, duck: [0.3, 0.2] },
  glass: {
    layers: [
      crack(5200, 0.3, 0.9),
      { kind: "hiss", type: "highpass", from: 6500, to: 9000, seconds: 0.7, volume: 0.3 },
      thump(160, 50, 0.16, 0.7),
      ...chime([2489, 3136, 2794, 3729, 4186], 0.045, 0.14, 0.09),
    ],
    room: 0.6,
    duck: [0.6, 0.5],
  },
  dizzy: {
    boost: 1.7,
    layers: [
      { kind: "beep", wave: "triangle", from: 1200, to: 600, seconds: 0.14, volume: 0.17 },
      {
        kind: "beep",
        wave: "triangle",
        from: 1400,
        to: 700,
        seconds: 0.16,
        volume: 0.17,
        delay: 0.1,
      },
    ],
    room: 0.2,
  },
  bark: {
    boost: 2.4,
    layers: [210, 260, 190].map((pitch, index): Layer => ({
      kind: "beep",
      wave: "sawtooth",
      from: pitch,
      to: pitch * 1.15,
      seconds: 0.07,
      volume: 0.17,
      cutoff: 1500,
      delay: index * 0.09,
    })),
    room: 0.15,
  },
  phone: { boost: 2.6, layers: chime([1319, 1760, 1319, 1760], 0.08, 0.08, 0.1), room: 0.1 },
  banner: {
    layers: [thump(140, 45, 0.2, 0.7), crack(1000, 0.09, 0.5)],
    room: 0.3,
    duck: [0.3, 0.25],
  },
  charge: {
    layers: [
      {
        kind: "beep",
        wave: "sawtooth",
        from: 70,
        to: 260,
        seconds: 0.68,
        volume: 0.34,
        attack: 0.3,
        cutoff: 1800,
      },
    ],
    room: 0.3,
    duck: [0.5, 0.7],
  },
  heartbeat: {
    layers: [thump(75, 42, 0.12, 0.7), { ...thump(68, 40, 0.14, 0.5), delay: 0.14 }],
    room: 0,
  },
  hurt: {
    layers: [
      thump(150, 45, 0.2, 0.95),
      crack(600, 0.12, 0.7),
      {
        kind: "beep",
        wave: "sawtooth",
        from: 240,
        to: 120,
        seconds: 0.18,
        volume: 0.17,
        cutoff: 1200,
      },
    ],
    room: 0.1,
    duck: [0.5, 0.35],
  },
  pickup: { boost: 2, layers: chime([784, 1175], 0.05, 0.12, 0.17), room: 0.12 },
  door: {
    layers: [
      { kind: "hiss", type: "bandpass", from: 300, to: 900, q: 2, seconds: 0.22, volume: 0.35 },
      thump(110, 60, 0.12, 0.45),
    ],
    room: 0.25,
  },
  denied: {
    boost: 1.6,
    layers: [
      { kind: "beep", wave: "square", from: 165, to: 155, seconds: 0.2, volume: 0.13, cutoff: 900 },
    ],
    room: 0.1,
  },
  memo: {
    boost: 2.6,
    layers: [
      { kind: "hiss", type: "bandpass", from: 2600, to: 900, q: 2, seconds: 0.16, volume: 0.35 },
    ],
    room: 0.12,
  },
  level: {
    layers: [...chime([523, 659, 784], 0.09, 0.4, 0.2), thump(110, 45, 0.3, 0.6)],
    room: 0.45,
  },
  win: { layers: [...cheer(0.7, 3.2), ...chime([523, 659, 784, 1047], 0.1, 0.7, 0.2)], room: 0.6 },
  lose: {
    layers: [
      {
        kind: "beep",
        wave: "sawtooth",
        from: 330,
        to: 55,
        seconds: 0.9,
        volume: 0.3,
        cutoff: 1600,
      },
      thump(120, 30, 0.6, 0.9),
    ],
    room: 0.5,
    duck: [0.9, 1.2],
  },
};

export interface Placement {
  readonly pan: number;
  readonly level: number;
  readonly muffled: boolean;
}

export const CENTERED: Placement = { pan: 0, level: 1, muffled: false };

const MUFFLED_CUTOFF = 750;
const LONGEST_SECONDS = 4.5;

export const playCue = (desk: Desk, cue: SoundCue, at: number, place: Placement): void => {
  const { layers, room, duck, boost = 1 } = CUES[cue];
  const { context } = desk;
  const input = context.createGain();
  const panner = context.createStereoPanner();
  const send = context.createGain();
  input.gain.value = boost * place.level * (place.muffled ? 0.55 : 1);
  panner.pan.value = place.pan;
  send.gain.value = room;

  if (place.muffled) {
    const wall = context.createBiquadFilter();
    wall.type = "lowpass";
    wall.frequency.value = MUFFLED_CUTOFF;
    input.connect(wall).connect(panner);
  } else {
    input.connect(panner);
  }

  panner.connect(desk.effects);
  panner.connect(send).connect(desk.room);

  for (const layer of layers) {
    const start = at + (layer.delay ?? 0);

    if (layer.kind === "beep") {
      beep(desk, input, start, layer);
    } else {
      hiss(desk, input, start, layer);
    }
  }

  if (duck !== undefined && place.level > 0.4 && !place.muffled) {
    duckMusic(desk, at, duck[0], duck[1]);
  }

  const watch = context.createConstantSource();
  watch.addEventListener("ended", () => {
    panner.disconnect();
    send.disconnect();
  });
  watch.start(at);
  watch.stop(at + LONGEST_SECONDS);
};
