import { beep, hiss } from "./desk";
import type { Desk } from "./desk";

export const STEP_SECONDS = 60 / 126 / 4;

export type Intensity = 0 | 1 | 2 | 3;

interface Song {
  readonly bass: ReadonlyArray<number>;
  readonly chords: ReadonlyArray<ReadonlyArray<number>>;
  readonly lead: ReadonlyArray<number>;
}

const REST = 0;

const CITY: Song = {
  bass: [40, 36, 43, 38, 40, 36, 45, 47],
  chords: [
    [64, 67, 71, 74],
    [60, 64, 67, 71],
    [62, 67, 71, 74],
    [62, 66, 69, 74],
    [64, 67, 71, 74],
    [60, 64, 67, 71],
    [60, 64, 69, 72],
    [63, 66, 71, 75],
  ],
  lead: [
    83,
    REST,
    REST,
    81,
    REST,
    79,
    REST,
    REST,
    78,
    REST,
    79,
    REST,
    REST,
    REST,
    74,
    REST,
    76,
    REST,
    REST,
    REST,
    79,
    REST,
    REST,
    78,
    REST,
    76,
    REST,
    REST,
    71,
    REST,
    REST,
    REST,
    74,
    REST,
    REST,
    79,
    REST,
    81,
    REST,
    REST,
    83,
    REST,
    86,
    REST,
    REST,
    REST,
    83,
    REST,
    81,
    REST,
    REST,
    REST,
    78,
    REST,
    81,
    REST,
    REST,
    REST,
    REST,
    REST,
    74,
    REST,
    78,
    REST,
  ],
};

const BOSS: Song = {
  bass: [40, 40, 41, 41, 40, 40, 38, 35],
  chords: [
    [64, 67, 71, 76],
    [64, 67, 71, 76],
    [65, 69, 72, 77],
    [65, 69, 72, 76],
    [64, 67, 71, 76],
    [64, 67, 70, 76],
    [62, 65, 69, 74],
    [63, 66, 71, 75],
  ],
  lead: [
    76,
    REST,
    76,
    REST,
    REST,
    79,
    REST,
    76,
    REST,
    REST,
    74,
    REST,
    71,
    REST,
    REST,
    REST,
    76,
    REST,
    76,
    REST,
    REST,
    83,
    REST,
    82,
    REST,
    REST,
    79,
    REST,
    76,
    REST,
    REST,
    REST,
    77,
    REST,
    77,
    REST,
    REST,
    81,
    REST,
    77,
    REST,
    REST,
    76,
    REST,
    72,
    REST,
    REST,
    REST,
    77,
    REST,
    76,
    REST,
    74,
    REST,
    72,
    REST,
    71,
    REST,
    REST,
    REST,
    75,
    REST,
    78,
    REST,
  ],
};

const pitch = (note: number): number => 440 * 2 ** ((note - 69) / 12);

const playPad = (desk: Desk, chord: ReadonlyArray<number>, at: number, volume: number): void => {
  for (const [index, note] of chord.entries()) {
    const from = pitch(note - 12) * (index % 2 === 0 ? 1.003 : 0.997);
    beep(desk, desk.music, at, {
      wave: "sawtooth",
      from,
      to: from,
      seconds: STEP_SECONDS * 17,
      volume,
      attack: 0.16,
      cutoff: 1300,
    });
  }
};

const playDrums = (desk: Desk, step: number, at: number, intensity: Intensity): void => {
  const beat = step % 16;

  if (beat % 4 === 0) {
    beep(desk, desk.music, at, { wave: "sine", from: 165, to: 42, seconds: 0.2, volume: 0.7 });
    hiss(desk, desk.music, at, {
      type: "bandpass",
      from: 2400,
      to: 1200,
      seconds: 0.012,
      volume: 0.3,
    });
  }

  if (beat === 4 || beat === 12) {
    hiss(desk, desk.music, at, {
      type: "bandpass",
      from: 1700,
      to: 1300,
      seconds: 0.15,
      volume: intensity >= 2 ? 0.7 : 0.4,
    });
    beep(desk, desk.music, at, {
      wave: "triangle",
      from: 230,
      to: 150,
      seconds: 0.09,
      volume: 0.3,
    });
  }

  if (beat % 4 === 2 || intensity >= 2) {
    hiss(desk, desk.music, at, {
      type: "highpass",
      from: 8000,
      to: 9000,
      seconds: beat % 4 === 2 ? 0.07 : 0.025,
      volume: beat % 4 === 2 ? 0.24 : 0.1,
    });
  }

  if (step % 128 === 0 && intensity >= 2) {
    hiss(desk, desk.music, at, {
      type: "highpass",
      from: 4500,
      to: 7000,
      seconds: 1.3,
      volume: 0.26,
    });
  }
};

const playBass = (desk: Desk, root: number, beat: number, at: number, driving: boolean): void => {
  const sounding = driving ? beat % 4 !== 0 : beat % 4 === 2;

  if (!sounding) {
    return;
  }

  const from = pitch(beat % 4 === 2 ? root + 12 : root);
  beep(desk, desk.music, at, {
    wave: "sawtooth",
    from,
    to: from,
    seconds: STEP_SECONDS * 1.4,
    volume: 0.36,
    cutoff: 1100,
  });
  beep(desk, desk.music, at, {
    wave: "sine",
    from: pitch(root),
    to: pitch(root),
    seconds: STEP_SECONDS * 1.6,
    volume: 0.3,
  });
};

const playArp = (
  desk: Desk,
  chord: ReadonlyArray<number>,
  step: number,
  at: number,
  volume: number,
): void => {
  const order = [0, 2, 1, 3, 2, 1, 3, 2] as const;
  const note = chord[order[step % 8] ?? 0] ?? 64;
  const from = pitch(note + (step % 16 >= 8 ? 12 : 0));
  beep(desk, desk.music, at, {
    wave: "square",
    from,
    to: from,
    seconds: 0.09,
    volume,
    cutoff: 3200,
  });
};

const playLead = (desk: Desk, note: number, at: number): void => {
  for (const detune of [0.996, 1.004]) {
    const from = pitch(note) * detune;
    beep(desk, desk.music, at, {
      wave: "sawtooth",
      from,
      to: from,
      seconds: STEP_SECONDS * 2.6,
      volume: 0.13,
      attack: 0.012,
      cutoff: 5200,
    });
  }
};

export const playStep = (
  desk: Desk,
  step: number,
  at: number,
  intensity: Intensity,
  boss: boolean,
): void => {
  const song = boss ? BOSS : CITY;
  const beat = step % 16;
  const bar = Math.floor(step / 16) % song.bass.length;
  const root = song.bass[bar] ?? 40;
  const chord = song.chords[bar] ?? [];

  if (beat === 0) {
    playPad(desk, chord, at, intensity === 0 ? 0.08 : 0.055);
  }

  if (intensity === 0) {
    if (beat % 2 === 0) {
      playArp(desk, chord, step / 2, at, 0.09);
    }

    return;
  }

  playDrums(desk, step, at, intensity);
  playBass(desk, root, beat, at, intensity >= 2 || boss);

  if (intensity >= 2) {
    playArp(desk, chord, step, at, 0.075);
  }

  const lead = song.lead[step % song.lead.length] ?? REST;

  if (intensity >= 3 && lead !== REST) {
    playLead(desk, lead, at);
  }
};
