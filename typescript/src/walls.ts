import {
  AQUA,
  BROWN,
  CREAM,
  DUSK,
  GOLD,
  GREEN,
  INK,
  MIST,
  NAVY,
  ORANGE,
  PAPER,
  PEACH,
  PERIWINKLE,
  PINE,
  PINK,
  PLUM,
  RED,
  SAND,
  SLATE,
  TAN,
  TEAL,
  UMBER,
  VIOLET,
  WINE,
} from "./palette";
import { drawPoster, drawText } from "./font";

export const WALL_SIZE = 128;
export const VISTA_PANELS = 4;

type Context = OffscreenCanvasRenderingContext2D;
type Painter = (context: Context, random: () => number) => void;

const fill = (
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

const speckle = (
  context: Context,
  random: () => number,
  count: number,
  color: string,
  top: number,
  bottom: number,
): void => {
  context.fillStyle = color;

  for (let index = 0; index < count; index += 1) {
    context.fillRect(
      Math.floor(random() * WALL_SIZE),
      top + Math.floor(random() * (bottom - top)),
      1 + Math.floor(random() * 2),
      1,
    );
  }
};

export interface Theme {
  readonly upper: string;
  readonly lower: string;
  readonly trim: string;
  readonly stripe: string;
  readonly carpet: string;
  readonly weave: string;
  readonly ceiling: string;
  readonly lamp: string;
  readonly light: readonly [number, number, number];
}

export const THEMES: readonly [Theme, Theme, Theme, Theme, Theme] = [
  {
    upper: CREAM,
    lower: DUSK,
    trim: GOLD,
    stripe: SLATE,
    carpet: SLATE,
    weave: DUSK,
    ceiling: SAND,
    lamp: PAPER,
    light: [1.06, 0.98, 0.9],
  },
  {
    upper: PINE,
    lower: NAVY,
    trim: AQUA,
    stripe: INK,
    carpet: NAVY,
    weave: PINE,
    ceiling: SLATE,
    lamp: AQUA,
    light: [0.86, 1.04, 1.1],
  },
  {
    upper: SAND,
    lower: WINE,
    trim: CREAM,
    stripe: PLUM,
    carpet: PLUM,
    weave: WINE,
    ceiling: SAND,
    lamp: PAPER,
    light: [1.08, 0.94, 0.94],
  },
  {
    upper: VIOLET,
    lower: PLUM,
    trim: PINK,
    stripe: INK,
    carpet: PLUM,
    weave: NAVY,
    ceiling: PLUM,
    lamp: VIOLET,
    light: [0.98, 0.9, 1.12],
  },
  {
    upper: PAPER,
    lower: PINE,
    trim: GOLD,
    stripe: INK,
    carpet: WINE,
    weave: RED,
    ceiling: CREAM,
    lamp: PAPER,
    light: [1.08, 1, 0.88],
  },
];

const paintBase = (context: Context, theme: Theme, random: () => number): void => {
  fill(context, theme.upper, 0, 0, 128, 82);
  speckle(context, random, 90, theme.trim, 8, 78);
  fill(context, INK, 0, 0, 128, 3);
  fill(context, theme.trim, 0, 3, 128, 4);
  fill(context, INK, 0, 7, 128, 1);
  fill(context, INK, 0, 80, 128, 2);
  fill(context, theme.trim, 0, 82, 128, 5);
  fill(context, INK, 0, 87, 128, 2);
  fill(context, theme.lower, 0, 89, 128, 39);

  for (let x = 0; x < 128; x += 32) {
    fill(context, theme.stripe, x, 89, 2, 30);
    fill(context, theme.stripe, x + 6, 95, 20, 1);
    fill(context, theme.stripe, x + 6, 95, 1, 18);
  }

  fill(context, INK, 0, 118, 128, 10);
  fill(context, theme.stripe, 0, 119, 128, 2);
};

export const paintWall =
  (theme: Theme): Painter =>
  (context, random) => {
    paintBase(context, theme, random);
  };

const PEOPLE = [
  [PEACH, UMBER, GREEN],
  [BROWN, INK, ORANGE],
  [TAN, INK, PINK],
  [PEACH, GOLD, TEAL],
  [UMBER, INK, GOLD],
  [PEACH, RED, VIOLET],
] as const;

export type Mood = "idle0" | "idle1" | "cheer0" | "cheer1" | "duck";

export const MOODS: ReadonlyArray<Mood> = ["idle0", "idle1", "cheer0", "cheer1", "duck"];

const paintOnlooker = (
  context: Context,
  mood: Mood,
  x: number,
  [skin, hair, shirt]: readonly [string, string, string],
): void => {
  const cheering = mood === "cheer0" || mood === "cheer1";
  const lift = { idle0: 0, idle1: 2, cheer0: -6, cheer1: -1, duck: 30 }[mood];
  const y = 38 + lift;

  const blob = (
    color: string,
    atX: number,
    atY: number,
    radiusX: number,
    radiusY: number,
  ): void => {
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(atX, atY, radiusX, radiusY, 0, 0, Math.PI * 2);
    context.fill();
  };

  if (cheering) {
    for (const side of [-1, 1]) {
      const wave = mood === "cheer0" ? side * 3 : -side * 2;
      context.strokeStyle = INK;
      context.lineCap = "round";
      context.lineWidth = 9;
      context.beginPath();
      context.moveTo(x + side * 13, y + 18);
      context.lineTo(x + side * 18 + wave, y - 14);
      context.stroke();
      context.strokeStyle = shirt;
      context.lineWidth = 6;
      context.stroke();
      blob(INK, x + side * 18 + wave, y - 16, 5, 5);
      blob(skin, x + side * 18 + wave, y - 16, 3.5, 3.5);
    }
  }

  blob(INK, x, y + 24, 20, 14);
  blob(shirt, x, y + 25, 18, 13);
  blob(INK, x, y, 14, 15);
  blob(skin, x, y + 1, 12, 13);
  blob(hair, x, y - 7, 12, 7);
  fill(context, INK, x - 6, y, 3, 3);
  fill(context, INK, x + 4, y, 3, 3);

  if (cheering) {
    blob(INK, x, y + 7, 4, 3.5);
  } else {
    fill(context, INK, x - 3, y + 7, 6, 1);
  }
};

export const paintCubicle =
  (variant: number, mood: Mood): Painter =>
  (context, random) => {
    fill(context, NAVY, 0, 0, 128, 128);
    fill(context, SLATE, 0, 0, 128, 14);
    fill(context, PAPER, 14, 3, 40, 5);
    fill(context, PAPER, 78, 3, 40, 5);
    fill(context, PINE, 8, 20, 30, 20);
    fill(context, TEAL, 10, 22, 26, 16);
    fill(context, PINE, 92, 24, 28, 18);
    fill(context, AQUA, 94, 26, 24, 14);
    const first = PEOPLE[(variant * 2) % PEOPLE.length] ?? PEOPLE[0];
    const second = PEOPLE[(variant * 2 + 1) % PEOPLE.length] ?? PEOPLE[1];
    paintOnlooker(context, mood, 38 + variant * 4, first);

    if (variant !== 1) {
      paintOnlooker(context, mood === "idle0" ? "idle1" : mood, 92 - variant * 3, second);
    }

    fill(context, INK, 0, 52, 128, 3);
    fill(context, MIST, 0, 55, 128, 6);
    fill(context, INK, 0, 61, 128, 1);
    fill(context, PERIWINKLE, 0, 62, 128, 66);

    for (let y = 64; y < 122; y += 3) {
      fill(context, y % 2 === 0 ? DUSK : MIST, 0, y, 128, 1);
    }

    speckle(context, random, 120, DUSK, 64, 120);
    fill(context, INK, 0, 55, 3, 73);
    fill(context, INK, 125, 55, 3, 73);
    fill(context, INK, 0, 121, 128, 7);

    for (const [index, color] of [GOLD, PINK, AQUA, PAPER].entries()) {
      const x = 14 + index * 28 + ((variant * 7) % 11);
      const y = 72 + ((index * 13 + variant * 9) % 24);
      fill(context, INK, x - 1, y - 1, 17, 17);
      fill(context, color, x, y, 15, 15);
      fill(context, INK, x + 3, y + 5, 9, 1);
      fill(context, INK, x + 3, y + 9, 6, 1);
    }
  };

export const paintGlass: Painter = (context) => {
  fill(context, TEAL, 0, 0, 128, 128);
  const gradient = context.createLinearGradient(0, 0, 90, 128);
  gradient.addColorStop(0, AQUA);
  gradient.addColorStop(0.5, TEAL);
  gradient.addColorStop(1, PINE);
  context.fillStyle = gradient;
  context.fillRect(5, 6, 118, 116);

  for (const [offset, width] of [
    [8, 18],
    [34, 7],
    [80, 24],
  ] as const) {
    context.fillStyle = "rgba(246,237,207,0.55)";
    context.beginPath();
    context.moveTo(offset, 122);
    context.lineTo(offset + 36, 6);
    context.lineTo(offset + 36 + width, 6);
    context.lineTo(offset + width, 122);
    context.fill();
  }

  fill(context, INK, 0, 0, 128, 6);
  fill(context, INK, 0, 122, 128, 6);
  fill(context, INK, 0, 0, 5, 128);
  fill(context, INK, 123, 0, 5, 128);
  fill(context, PAPER, 5, 70, 118, 3);
  fill(context, PAPER, 5, 76, 118, 1);
};

export const paintWhiteboard =
  (theme: Theme, secret: boolean): Painter =>
  (context, random) => {
    paintBase(context, theme, random);
    fill(context, INK, 5, 13, 118, 66);
    fill(context, PERIWINKLE, 7, 15, 114, 62);
    fill(context, PAPER, 10, 18, 108, 53);
    drawText(context, "Q3 SYNERGY", 15, 23, RED);
    context.strokeStyle = TEAL;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(16, 62);
    context.lineTo(34, 52);
    context.lineTo(48, 56);
    context.lineTo(68, 38);
    context.stroke();
    fill(context, NAVY, 16, 65, 54, 1);
    fill(context, NAVY, 16, 36, 1, 30);
    fill(context, GOLD, 84, 20, 26, 14);
    fill(context, INK, 87, 25, 18, 1);
    fill(context, INK, 87, 29, 12, 1);

    if (secret) {
      drawText(context, "13", 88, 48, PINK, "left", 2);
    } else {
      drawText(context, "8PM!", 84, 50, RED);
      fill(context, RED, 83, 60, 25, 2);
    }

    fill(context, RED, 20, 73, 12, 3);
    fill(context, TEAL, 36, 73, 12, 3);
  };

export const paintDoor: Painter = (context, random) => {
  fill(context, INK, 0, 0, 128, 128);
  fill(context, BROWN, 7, 7, 114, 121);

  for (let x = 8; x < 120; x += 2) {
    if (random() < 0.4) {
      fill(context, random() < 0.5 ? UMBER : TAN, x, 7, 1, 121);
    }
  }

  fill(context, INK, 34, 20, 60, 44);
  fill(context, TEAL, 37, 23, 54, 38);
  fill(context, AQUA, 41, 23, 10, 38);
  fill(context, INK, 63, 20, 3, 44);
  fill(context, INK, 18, 78, 92, 2);
  fill(context, INK, 18, 78, 2, 40);
  fill(context, INK, 108, 78, 2, 40);
  fill(context, INK, 98, 66, 14, 8);
  fill(context, GOLD, 100, 68, 10, 4);
};

export const paintElevator: Painter = (context) => {
  fill(context, SLATE, 0, 0, 128, 128);
  fill(context, INK, 8, 24, 112, 104);
  const gradient = context.createLinearGradient(12, 0, 116, 0);
  gradient.addColorStop(0, DUSK);
  gradient.addColorStop(0.5, MIST);
  gradient.addColorStop(1, DUSK);
  context.fillStyle = gradient;
  context.fillRect(12, 28, 104, 100);
  fill(context, INK, 62, 28, 4, 100);
  fill(context, INK, 24, 3, 80, 19);
  fill(context, RED, 26, 5, 76, 15);
  drawPoster(context, "EXIT", 64, 6, 1, PAPER, INK, "center");
  fill(context, INK, 110, 66, 14, 24);
  fill(context, GOLD, 113, 69, 8, 7);
  fill(context, GREEN, 113, 79, 8, 7);
};

export const paintStreet: Painter = (context, random) => {
  fill(context, INK, 0, 0, 128, 128);
  const gradient = context.createLinearGradient(0, 24, 0, 110);
  gradient.addColorStop(0, NAVY);
  gradient.addColorStop(0.6, VIOLET);
  gradient.addColorStop(1, PINK);
  context.fillStyle = gradient;
  context.fillRect(8, 26, 112, 102);

  for (let index = 0; index < 46; index += 1) {
    const color = [GOLD, PINK, AQUA][index % 3] ?? GOLD;
    fill(context, color, 12 + random() * 100, 60 + random() * 60, 3, 3);
  }

  fill(context, INK, 60, 26, 7, 102);
  fill(context, GOLD, 62, 26, 3, 102);
  fill(context, INK, 4, 2, 120, 22);
  fill(context, RED, 6, 4, 116, 18);
  drawPoster(context, "THE SHOW", 64, 6, 1, PAPER, INK, "center");
};

export const paintCarpet =
  (theme: Theme): Painter =>
  (context, random) => {
    fill(context, theme.carpet, 0, 0, 128, 128);
    context.fillStyle = theme.weave;

    for (const [x, y] of [
      [32, 32],
      [96, 96],
    ] as const) {
      context.beginPath();
      context.moveTo(x, y - 26);
      context.lineTo(x + 26, y);
      context.lineTo(x, y + 26);
      context.lineTo(x - 26, y);
      context.fill();
    }

    speckle(context, random, 260, theme.weave, 0, 128);
    speckle(context, random, 260, INK, 0, 128);
    fill(context, INK, 0, 0, 128, 1);
    fill(context, INK, 0, 0, 1, 128);
  };

export const paintCeiling =
  (theme: Theme): Painter =>
  (context, random) => {
    fill(context, theme.ceiling, 0, 0, 128, 128);
    speckle(context, random, 200, theme.stripe, 0, 128);

    for (const line of [0, 64]) {
      fill(context, INK, 0, line, 128, 2);
      fill(context, INK, line, 0, 2, 128);
    }

    fill(context, INK, 10, 10, 46, 46);
    fill(context, theme.lamp, 13, 13, 40, 40);
  };

const SKIES = [
  [PERIWINKLE, PEACH, ORANGE],
  [DUSK, PINK, ORANGE],
  [NAVY, VIOLET, PINK],
  [INK, NAVY, VIOLET],
] as const;

export const SKY_PHASES = SKIES.length;
export const BEAM_FRAMES = 3;

const STADIUM_X = 190;

const paintStadium = (
  context: Context,
  floor: number,
  phase: number,
  frame: number,
  ground: number,
): void => {
  const size = 22 + floor * 11;

  for (let beam = 0; beam < 4; beam += 1) {
    const sway = Math.sin((frame / BEAM_FRAMES) * Math.PI * 2 + beam * 1.7) * 16;
    const x = STADIUM_X + (beam - 1.5) * size * 0.45;
    context.fillStyle = phase < 1 ? "rgba(246,237,207,0.22)" : "rgba(246,237,207,0.42)";
    context.beginPath();
    context.moveTo(x - 1, ground - size * 0.3);
    context.lineTo(x + sway + (beam - 1.5) * 22 - 7, 10);
    context.lineTo(x + sway + (beam - 1.5) * 22 + 7, 10);
    context.lineTo(x + 1, ground - size * 0.3);
    context.fill();
  }

  context.fillStyle = INK;
  context.beginPath();
  context.ellipse(STADIUM_X, ground, size, size * 0.52, 0, Math.PI, 0);
  context.fill();
  context.fillStyle = PINK;
  context.beginPath();
  context.ellipse(STADIUM_X, ground - size * 0.34, size * 0.72, size * 0.13, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = PAPER;
  context.beginPath();
  context.ellipse(STADIUM_X, ground - size * 0.36, size * 0.5, size * 0.06, 0, 0, Math.PI * 2);
  context.fill();

  for (let light = 0; light < 9; light += 1) {
    fill(context, GOLD, STADIUM_X - size * 0.8 + light * size * 0.2, ground - size * 0.14, 2, 2);
  }
};

export const paintVista =
  (theme: Theme, floor: number, phase: number, frame: number): Painter =>
  (context, random) => {
    const [high, middle, low] = SKIES[phase] ?? SKIES[0];
    const width = WALL_SIZE * VISTA_PANELS;
    const gradient = context.createLinearGradient(0, 8, 0, 86);
    gradient.addColorStop(0, high);
    gradient.addColorStop(0.62, middle);
    gradient.addColorStop(1, low);
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, 100);

    if (phase === 0) {
      context.fillStyle = PAPER;
      context.beginPath();
      context.arc(420, 58, 15, 0, Math.PI * 2);
      context.fill();
    } else {
      for (let star = 0; star < phase * 26; star += 1) {
        fill(context, PAPER, random() * width, 10 + random() * 40, 1, 1);
      }
    }

    const skyline = 60 - floor * 5;

    for (let building = 0; building < 34; building += 1) {
      const x = building * 15.5;
      const top = skyline + random() * 26;
      fill(context, phase > 1 ? NAVY : SLATE, x, top, 14, 100 - top);
    }

    paintStadium(context, floor, phase, frame, 92);

    for (let building = 0; building < 24; building += 1) {
      const x = building * 22 + random() * 6;
      const top = skyline + 18 + random() * 20;
      const near = Math.abs(x + 9 - STADIUM_X) < 34 + floor * 10;

      if (near) {
        continue;
      }

      fill(context, INK, x, top, 19, 100 - top);

      for (let window = 0; window < 7; window += 1) {
        if (random() < 0.32 + phase * 0.14) {
          const column = x + 3 + (window % 3) * 5;
          fill(context, GOLD, column, top + 4 + Math.floor(window / 3) * 6, 2, 3);
        }
      }
    }

    fill(context, INK, 0, 0, width, 9);
    fill(context, theme.trim, 0, 3, width, 4);
    fill(context, INK, 0, 91, width, 2);
    fill(context, theme.trim, 0, 93, width, 5);
    fill(context, INK, 0, 98, width, 2);
    fill(context, theme.lower, 0, 100, width, 18);
    fill(context, INK, 0, 118, width, 10);

    for (let panel = 0; panel < VISTA_PANELS; panel += 1) {
      const x = panel * WALL_SIZE;
      fill(context, theme.upper, x, 8, 7, 84);
      fill(context, theme.upper, x + 121, 8, 7, 84);
      fill(context, INK, x + 7, 8, 3, 84);
      fill(context, INK, x + 118, 8, 3, 84);
      fill(context, INK, x + 63, 8, 2, 84);
    }
  };

export const CLOCK_SIZE = 48;

export const paintClock =
  (minutes: number): Painter =>
  (context) => {
    const middle = CLOCK_SIZE / 2;
    context.fillStyle = INK;
    context.beginPath();
    context.arc(middle, middle, 23, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = RED;
    context.beginPath();
    context.arc(middle, middle, 21, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PAPER;
    context.beginPath();
    context.arc(middle, middle, 17, 0, Math.PI * 2);
    context.fill();

    for (let hour = 0; hour < 12; hour += 1) {
      const angle = (hour / 12) * Math.PI * 2;
      fill(
        context,
        INK,
        middle + Math.cos(angle) * 14 - 1,
        middle + Math.sin(angle) * 14 - 1,
        2,
        2,
      );
    }

    for (const [turn, length, thickness] of [
      [(minutes / 720) * Math.PI * 2, 9, 4],
      [(minutes / 60) * Math.PI * 2, 14, 2.5],
    ] as const) {
      context.strokeStyle = INK;
      context.lineWidth = thickness;
      context.lineCap = "round";
      context.beginPath();
      context.moveTo(middle, middle);
      context.lineTo(middle + Math.sin(turn) * length, middle - Math.cos(turn) * length);
      context.stroke();
    }
  };

export const NOTICE_WIDTH = 60;
export const NOTICE_HEIGHT = 66;

const NOTICES = [
  { title: "TEAM", line: "SMILE!", ink: GOLD, picture: TEAL },
  { title: "TONIGHT", line: "8PM SHOW", ink: RED, picture: PINK },
  { title: "STAY", line: "LATE", ink: NAVY, picture: SAND },
] as const;

export const NOTICE_COUNT = NOTICES.length;

export const paintNotice =
  (index: number): Painter =>
  (context) => {
    const notice = NOTICES[index] ?? NOTICES[0];
    fill(context, INK, 0, 0, NOTICE_WIDTH, NOTICE_HEIGHT);
    fill(context, PAPER, 2, 2, NOTICE_WIDTH - 4, NOTICE_HEIGHT - 4);
    drawPoster(context, notice.title, 30, 5, 1, notice.ink, INK, "center");
    context.fillStyle = notice.picture;
    context.beginPath();
    context.arc(30, 37, 14, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = INK;

    if (index === 1) {
      for (const [x, height] of [
        [20, 10],
        [26, 17],
        [32, 13],
        [38, 19],
      ] as const) {
        context.fillRect(x, 48 - height, 4, height);
      }
    } else {
      context.fillRect(24, 32, 3, 4);
      context.fillRect(33, 32, 3, 4);
      context.fillRect(24, index === 0 ? 42 : 43, 12, 2);
    }

    drawText(context, notice.line, 30, 55, INK, "center");
  };
