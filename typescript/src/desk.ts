export interface Desk {
  readonly context: BaseAudioContext;
  readonly noise: AudioBuffer;
  readonly effects: GainNode;
  readonly music: GainNode;
  readonly tone: BiquadFilterNode;
  readonly duck: GainNode;
  readonly room: ConvolverNode;
}

const fillNoise = (samples: Float32Array, fade: number): void => {
  let seed = 1989;

  for (let index = 0; index < samples.length; index += 1) {
    seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0;
    const value = (seed / 4_294_967_296) * 2 - 1;
    samples[index] = fade === 0 ? value : value * (1 - index / samples.length) ** fade;
  }
};

const ROOM_SECONDS = 1.1;

export const createDesk = (context: BaseAudioContext): Desk => {
  const noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
  fillNoise(noise.getChannelData(0), 0);
  const echo = context.createBuffer(2, context.sampleRate * ROOM_SECONDS, context.sampleRate);
  const tail = new Float32Array(echo.length + 700);
  fillNoise(tail, 3.2);
  echo.copyToChannel(tail.slice(0, echo.length), 0);
  echo.copyToChannel(tail.slice(700, 700 + echo.length), 1);

  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.knee.value = 8;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.12;
  limiter.connect(context.destination);

  const room = context.createConvolver();
  room.buffer = echo;
  const roomLevel = context.createGain();
  roomLevel.gain.value = 0.32;
  room.connect(roomLevel).connect(limiter);

  const effects = context.createGain();
  effects.gain.value = 0.95;
  effects.connect(limiter);

  const duck = context.createGain();
  const tone = context.createBiquadFilter();
  tone.type = "lowpass";
  tone.frequency.value = 9000;
  const music = context.createGain();
  music.gain.value = 0.42;
  music.connect(tone).connect(duck).connect(limiter);

  return { context, noise, effects, music, tone, duck, room };
};

export interface Beep {
  readonly wave: OscillatorType;
  readonly from: number;
  readonly to: number;
  readonly seconds: number;
  readonly volume: number;
  readonly attack?: number;
  readonly cutoff?: number;
}

export const beep = (desk: Desk, out: AudioNode, at: number, sound: Beep): void => {
  const { context } = desk;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const attack = sound.attack ?? 0.003;
  oscillator.type = sound.wave;
  oscillator.frequency.setValueAtTime(sound.from, at);
  oscillator.frequency.exponentialRampToValueAtTime(sound.to, at + sound.seconds);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(sound.volume, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + sound.seconds);

  if (sound.cutoff === undefined) {
    oscillator.connect(gain).connect(out);
  } else {
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(sound.cutoff, at);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(120, sound.cutoff * 0.25),
      at + sound.seconds,
    );
    oscillator.connect(filter).connect(gain).connect(out);
  }

  oscillator.start(at);
  oscillator.stop(at + attack + sound.seconds + 0.02);
};

export interface Hiss {
  readonly type: BiquadFilterType;
  readonly from: number;
  readonly to: number;
  readonly q?: number;
  readonly seconds: number;
  readonly volume: number;
  readonly attack?: number;
}

export const hiss = (desk: Desk, out: AudioNode, at: number, sound: Hiss): void => {
  const { context } = desk;
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  const attack = sound.attack ?? 0.001;
  source.buffer = desk.noise;
  source.loop = true;
  filter.type = sound.type;
  filter.Q.value = sound.q ?? 0.8;
  filter.frequency.setValueAtTime(sound.from, at);
  filter.frequency.exponentialRampToValueAtTime(sound.to, at + attack + sound.seconds);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(sound.volume, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + sound.seconds);
  source.connect(filter).connect(gain).connect(out);
  source.start(at, (at * 0.37) % 0.9);
  source.stop(at + attack + sound.seconds + 0.02);
};

export const duckMusic = (desk: Desk, at: number, depth: number, seconds: number): void => {
  const { gain } = desk.duck;
  gain.cancelScheduledValues(at);
  gain.setTargetAtTime(1 - depth, at, 0.008);
  gain.setTargetAtTime(1, at + 0.09, seconds / 3);
};
