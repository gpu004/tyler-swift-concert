export const INK = "#12152b";
export const NAVY = "#1f2547";
export const SLATE = "#343c66";
export const DUSK = "#4d5a8c";
export const PERIWINKLE = "#7d8dbf";
export const MIST = "#b3bfe0";
export const PAPER = "#f6edcf";
export const CREAM = "#eddfae";
export const SAND = "#cdb582";
export const GOLD = "#d69a36";
export const ORANGE = "#ee7a2c";
export const RED = "#c72f37";
export const WINE = "#7a1d33";
export const PLUM = "#43203a";
export const BROWN = "#8a5a34";
export const UMBER = "#5a3428";
export const TAN = "#d9a066";
export const PEACH = "#f0c38e";
export const TEAL = "#2f93a3";
export const AQUA = "#7fd1d6";
export const PINE = "#1d5566";
export const GREEN = "#3f9a5c";
export const PINK = "#f0609e";
export const VIOLET = "#6c3f98";

const INKS = [
  INK,
  NAVY,
  SLATE,
  DUSK,
  PERIWINKLE,
  MIST,
  PAPER,
  CREAM,
  SAND,
  GOLD,
  ORANGE,
  RED,
  WINE,
  PLUM,
  BROWN,
  UMBER,
  TAN,
  PEACH,
  TEAL,
  AQUA,
  PINE,
  GREEN,
  PINK,
  VIOLET,
] as const;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const;
const DITHER_SPREAD = 44;
const LEVELS = 32;

export const packed = (hex: string): number => {
  const value = Number.parseInt(hex.slice(1), 16);
  const red = value >>> 16;
  const green = (value >>> 8) & 0xff;
  const blue = value & 0xff;

  return (0xff_00_00_00 | (blue << 16) | (green << 8) | red) >>> 0;
};

const nearestInk = (red: number, green: number, blue: number): number => {
  let best = 0;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const hex of INKS) {
    const ink = packed(hex);
    const offRed = (ink & 0xff) - red;
    const offGreen = ((ink >>> 8) & 0xff) - green;
    const offBlue = ((ink >>> 16) & 0xff) - blue;
    const distance = offRed * offRed * 0.9 + offGreen * offGreen * 1.4 + offBlue * offBlue * 0.7;

    if (distance < bestDistance) {
      best = ink;
      bestDistance = distance;
    }
  }

  return best;
};

const buildTable = (): Uint32Array => {
  const table = new Uint32Array(LEVELS ** 3);

  for (let index = 0; index < table.length; index += 1) {
    const red = (index >>> 10) * 8 + 4;
    const green = ((index >>> 5) & 31) * 8 + 4;
    const blue = (index & 31) * 8 + 4;
    table[index] = nearestInk(red, green, blue);
  }

  return table;
};

const TABLE = buildTable();
const OFFSETS = Int32Array.from(BAYER, (step) =>
  Math.round(((step + 0.5) / 16 - 0.5) * DITHER_SPREAD),
);

const clampLevel = (value: number): number => (value < 0 ? 0 : value > 255 ? 31 : value >> 3);

export const print = (pixels: Uint32Array, width: number): void => {
  const height = pixels.length / width;
  let index = 0;

  for (let y = 0; y < height; y += 1) {
    const row = (y & 3) * 4;

    for (let x = 0; x < width; x += 1) {
      const color = pixels[index] ?? 0;
      const offset = OFFSETS[row + (x & 3)] ?? 0;
      const red = clampLevel((color & 0xff) + offset);
      const green = clampLevel(((color >>> 8) & 0xff) + offset);
      const blue = clampLevel(((color >>> 16) & 0xff) + offset);
      pixels[index] = TABLE[(red << 10) | (green << 5) | blue] ?? 0;
      index += 1;
    }
  }
};
