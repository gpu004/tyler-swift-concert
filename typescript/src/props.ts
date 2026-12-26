import type { PickupKind } from "./levels";
import {
  AQUA,
  BROWN,
  CREAM,
  DUSK,
  GOLD,
  GREEN,
  INK,
  MIST,
  ORANGE,
  PAPER,
  PEACH,
  PERIWINKLE,
  PINK,
  RED,
  SAND,
  SLATE,
  TAN,
  TEAL,
  UMBER,
  VIOLET,
  WINE,
} from "./palette";
import { drawText } from "./font";

type Context = OffscreenCanvasRenderingContext2D;
type Painter = (context: Context) => void;
type Corner = readonly [number, number];

export const PROP_SIZE = 64;
export const WEAPON_WIDTH = 190;
export const WEAPON_HEIGHT = 150;

export type WeaponPicture = "stapler" | "stapler-fire" | "keyboard" | "keyboard-swing" | "cannon";

const box = (
  context: Context,
  color: string,
  x: number,
  y: number,
  width: number,
  height: number,
): void => {
  context.fillStyle = color;
  context.fillRect(x, y, width, height);
};

const shape = (context: Context, color: string, corners: ReadonlyArray<Corner>): void => {
  context.fillStyle = color;
  context.beginPath();

  for (const [x, y] of corners) {
    context.lineTo(x, y);
  }

  context.closePath();
  context.fill();
};

const disc = (context: Context, color: string, x: number, y: number, radius: number): void => {
  context.fillStyle = color;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
};

const stroke = (
  context: Context,
  color: string,
  width: number,
  corners: ReadonlyArray<Corner>,
): void => {
  context.strokeStyle = color;
  context.lineWidth = width;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();

  for (const [x, y] of corners) {
    context.lineTo(x, y);
  }

  context.stroke();
};

export const PICKUP_PAINTERS: Readonly<Record<PickupKind, Painter>> = {
  coffee: (context) => {
    shape(context, PAPER, [
      [18, 26],
      [46, 26],
      [42, 61],
      [22, 61],
    ]);
    box(context, UMBER, 16, 20, 32, 7);
    shape(context, BROWN, [
      [20, 36],
      [45, 36],
      [43, 50],
      [21, 50],
    ]);
    disc(context, PAPER, 32, 43, 5);
    stroke(context, MIST, 2, [
      [27, 15],
      [24, 10],
      [28, 5],
    ]);
    stroke(context, MIST, 2, [
      [37, 15],
      [34, 10],
      [38, 5],
    ]);
  },
  staples: (context) => {
    box(context, RED, 7, 34, 50, 27);
    box(context, WINE, 7, 34, 50, 6);
    box(context, PAPER, 11, 43, 42, 13);
    drawText(context, "STAPLE", 32, 46, INK, "center");
    box(context, MIST, 15, 26, 34, 8);

    for (let x = 18; x < 48; x += 5) {
      box(context, DUSK, x, 26, 1, 8);
    }
  },
  keycard: (context) => {
    stroke(context, GOLD, 3, [
      [32, 28],
      [22, 5],
      [42, 5],
      [32, 28],
    ]);
    box(context, PINK, 9, 27, 46, 33);
    box(context, PAPER, 13, 32, 15, 18);
    disc(context, TAN, 20, 38, 4);
    box(context, TEAL, 15, 43, 11, 7);
    box(context, PAPER, 32, 33, 18, 3);
    box(context, PAPER, 32, 39, 13, 3);
    box(context, GOLD, 32, 47, 18, 8);
  },
  confetti: (context) => {
    shape(context, VIOLET, [
      [14, 26],
      [50, 26],
      [37, 61],
      [27, 61],
    ]);
    shape(context, GOLD, [
      [17, 33],
      [47, 33],
      [45, 39],
      [19, 39],
    ]);
    box(context, GOLD, 25, 50, 14, 4);

    for (const [index, color] of [PINK, AQUA, GOLD, GREEN, PAPER, ORANGE].entries()) {
      box(context, color, 9 + index * 8, 8 + ((index * 7) % 13), 6, 6);
    }
  },
  vinyl: (context) => {
    for (const [radius, color] of [
      [28, INK],
      [26, GOLD],
      [19, ORANGE],
      [17, GOLD],
      [9, PINK],
      [2, INK],
    ] as const) {
      disc(context, color, 32, 33, radius);
    }

    box(context, PAPER, 17, 17, 7, 3);
  },
  cat: (context) => {
    disc(context, SLATE, 32, 48, 13);
    stroke(context, SLATE, 6, [
      [45, 56],
      [55, 52],
      [54, 38],
    ]);
    shape(context, SLATE, [
      [18, 22],
      [18, 5],
      [29, 14],
      [35, 14],
      [46, 5],
      [46, 22],
      [40, 34],
      [24, 34],
    ]);
    box(context, GOLD, 22, 20, 7, 6);
    box(context, GOLD, 35, 20, 7, 6);
    box(context, INK, 25, 20, 2, 6);
    box(context, INK, 38, 20, 2, 6);
    box(context, PINK, 30, 28, 4, 2);
    box(context, RED, 22, 35, 20, 3);
    disc(context, GOLD, 32, 40, 3);
  },
  bracelet: (context) => {
    for (let bead = 0; bead < 16; bead += 1) {
      const angle = (bead / 16) * Math.PI * 2;
      const color = [PINK, GOLD, AQUA, PAPER, GREEN, ORANGE][bead % 6] ?? PINK;
      disc(context, INK, 32 + Math.cos(angle) * 21, 40 + Math.sin(angle) * 15, 6);
      disc(context, color, 32 + Math.cos(angle) * 21, 40 + Math.sin(angle) * 15, 4.5);
    }
  },
};

export const paintPrinter: Painter = (context) => {
  box(context, PAPER, 18, 3, 28, 16);
  box(context, SLATE, 11, 16, 42, 9);
  box(context, MIST, 7, 24, 50, 37);
  box(context, PERIWINKLE, 7, 42, 50, 3);
  box(context, INK, 13, 48, 38, 6);
  box(context, PAPER, 17, 50, 30, 9);
  box(context, RED, 11, 29, 9, 7);
  shape(context, GOLD, [
    [42, 26],
    [52, 41],
    [32, 41],
  ]);
  box(context, INK, 41, 31, 2, 5);
  box(context, INK, 41, 38, 2, 2);
};

export const paintBrokenPrinter: Painter = (context) => {
  shape(context, SLATE, [
    [7, 60],
    [11, 46],
    [24, 40],
    [39, 45],
    [52, 49],
    [57, 60],
  ]);
  box(context, INK, 20, 47, 16, 6);
  box(context, ORANGE, 25, 45, 5, 6);
  box(context, PAPER, 5, 55, 12, 5);
  box(context, PAPER, 44, 53, 14, 6);
};

export const paintMemo: Painter = (context) => {
  shape(context, PAPER, [
    [8, 14],
    [54, 7],
    [58, 48],
    [13, 56],
  ]);
  shape(context, RED, [
    [8, 14],
    [54, 7],
    [55, 17],
    [9, 24],
  ]);
  stroke(context, PERIWINKLE, 2, [
    [18, 33],
    [47, 28],
  ]);
  stroke(context, PERIWINKLE, 2, [
    [19, 40],
    [48, 35],
  ]);
  stroke(context, PERIWINKLE, 2, [
    [20, 47],
    [38, 44],
  ]);
};

const paintHand = (context: Context, x: number, y: number): void => {
  stroke(context, SLATE, 34, [
    [x + 34, y + 62],
    [x + 20, y + 34],
  ]);
  stroke(context, PAPER, 34, [
    [x + 21, y + 33],
    [x + 19, y + 29],
  ]);
  stroke(context, PEACH, 27, [
    [x + 15, y + 22],
    [x + 4, y + 8],
  ]);

  for (const [index, color] of [PINK, GOLD, AQUA, PINK].entries()) {
    disc(context, color, x + 4 + index * 9, y + 27 - index * 2, 4);
  }
};

const paintFingers = (context: Context, x: number, y: number): void => {
  for (let finger = 0; finger < 4; finger += 1) {
    stroke(context, INK, 13, [
      [x + finger * 9, y + finger * 5],
      [x - 13 + finger * 9, y + 7 + finger * 5],
    ]);
    stroke(context, PEACH, 9, [
      [x + finger * 9, y + finger * 5],
      [x - 13 + finger * 9, y + 7 + finger * 5],
    ]);
  }
};

const paintStapler =
  (firing: boolean): Painter =>
  (context) => {
    const jaw = firing ? 10 : 0;
    paintHand(context, 118, 84);
    shape(context, SLATE, [
      [28, 72],
      [120, 116],
      [104, 136],
      [16, 86],
    ]);
    shape(context, MIST, [
      [26, 64 + jaw * 0.5],
      [116, 108],
      [110, 117],
      [22, 74 + jaw * 0.5],
    ]);
    shape(context, RED, [
      [20, 38 + jaw],
      [38, 28 + jaw],
      [140, 84],
      [122, 116],
      [18, 62 + jaw],
    ]);
    shape(context, ORANGE, [
      [30, 37 + jaw],
      [40, 32 + jaw],
      [130, 82],
      [122, 88],
    ]);
    shape(context, WINE, [
      [18, 54 + jaw],
      [122, 108],
      [122, 116],
      [18, 62 + jaw],
    ]);
    paintFingers(context, 100, 72);

    if (firing) {
      shape(context, GOLD, [
        [22, 50],
        [2, 58],
        [12, 44],
        [0, 30],
        [16, 32],
        [20, 12],
        [30, 30],
        [44, 20],
        [36, 38],
      ]);
      shape(context, PAPER, [
        [24, 46],
        [12, 48],
        [18, 40],
        [12, 33],
        [22, 34],
        [28, 32],
        [32, 38],
      ]);
    }
  };

const paintKeyboard =
  (swinging: boolean): Painter =>
  (context) => {
    context.save();
    context.translate(95, 90);
    context.rotate(swinging ? -0.75 : 0.35);
    context.translate(-95, -90);
    paintHand(context, 128, 84);
    box(context, SLATE, 14, 62, 142, 52);
    box(context, CREAM, 18, 65, 134, 44);

    for (let row = 0; row < 4; row += 1) {
      for (let key = 0; key < 12; key += 1) {
        const color = (row * 5 + key) % 9 === 0 ? RED : SAND;
        box(context, color, 21 + key * 11, 68 + row * 10, 9, 8);
      }
    }

    paintFingers(context, 134, 78);
    context.restore();
  };

const paintCannon: Painter = (context) => {
  paintHand(context, 112, 88);
  shape(context, VIOLET, [
    [66, 142],
    [30, 34],
    [138, 22],
    [116, 138],
  ]);
  shape(context, GOLD, [
    [36, 52],
    [135, 41],
    [132, 56],
    [41, 67],
  ]);
  shape(context, GOLD, [
    [52, 100],
    [124, 94],
    [122, 105],
    [56, 110],
  ]);
  shape(context, INK, [
    [30, 34],
    [50, 18],
    [118, 11],
    [138, 22],
    [118, 34],
    [52, 41],
  ]);

  for (const [index, color] of [PINK, AQUA, GOLD, PAPER, GREEN, ORANGE, PINK].entries()) {
    box(context, color, 44 + index * 13, 14 + ((index * 5) % 13), 8, 8);
  }

  paintFingers(context, 108, 82);
};

export const WEAPON_PAINTERS: Readonly<Record<WeaponPicture, Painter>> = {
  stapler: paintStapler(false),
  "stapler-fire": paintStapler(true),
  keyboard: paintKeyboard(false),
  "keyboard-swing": paintKeyboard(true),
  cannon: paintCannon,
};
