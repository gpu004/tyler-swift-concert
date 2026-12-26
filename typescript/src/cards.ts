import { drawPoster, drawText } from "./font";
import { CREAM, DUSK, GOLD, INK, NAVY, PAPER, RED, SAND, SLATE, TEAL } from "./palette";
import type { Tone } from "./state";

export type Context = OffscreenCanvasRenderingContext2D;

export const TONE_INKS: Readonly<Record<Tone, string>> = { gold: GOLD, red: RED, blue: TEAL };

export const fill = (
  context: Context,
  color: string,
  x: number,
  y: number,
  width: number,
  height: number,
): void => {
  context.fillStyle = color;
  context.fillRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height));
};

const isTorn = (index: number, seed: number): boolean => (index * 7 + seed * 13) % 11 < 4;

export const paperCard = (
  context: Context,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string = CREAM,
): void => {
  fill(context, INK, x + 2, y + 3, width, height);
  fill(context, INK, x - 1, y - 1, width + 2, height + 2);
  fill(context, color, x, y, width, height);
  const steps = Math.floor(width / 6);

  for (let index = 0; index < steps; index += 1) {
    if (isTorn(index, width)) {
      fill(context, color, x + index * 6, y - 2, 5, 2);
    }

    if (isTorn(index, height)) {
      fill(context, INK, x + index * 6, y + height - 1, 4, 2);
    }
  }

  fill(context, SAND, x + 1, y + height - 2, width - 2, 1);
  fill(context, INK, x, y, 2, 2);
  fill(context, INK, x + width - 2, y + height - 2, 2, 2);
};

export const dottedRule = (context: Context, x: number, y: number, width: number): void => {
  for (let dot = 0; dot < width; dot += 3) {
    fill(context, INK, x + dot, y, 1, 1);
  }
};

export const tag = (
  context: Context,
  value: string,
  x: number,
  y: number,
  color: string,
  ink: string = PAPER,
): void => {
  const width = value.length * 6 + 5;
  fill(context, INK, x - width / 2 - 1, y - 1, width + 2, 13);
  fill(context, color, x - width / 2, y, width, 11);
  drawText(context, value, x, y + 2, ink, "center");
  fill(context, INK, x - 2, y + 12, 5, 2);
  fill(context, INK, x - 1, y + 14, 3, 1);
};

export const stampMark = (
  context: Context,
  value: string,
  x: number,
  y: number,
  scale: number,
  turn: number,
): void => {
  const width = value.length * 6 * scale + 14;
  const height = 14 * scale + 12;
  context.save();
  context.translate(x, y);
  context.rotate(turn);
  context.strokeStyle = RED;
  context.lineWidth = 3;
  context.strokeRect(-width / 2, -height / 2, width, height);
  context.lineWidth = 1;
  context.strokeRect(-width / 2 + 4, -height / 2 + 4, width - 8, height - 8);
  drawPoster(context, value, 0, -7 * scale, scale, RED, "rgba(0,0,0,0)", "center");
  context.restore();
};

export const halftone = (
  context: Context,
  color: string,
  x: number,
  y: number,
  radius: number,
): void => {
  for (let row = -radius; row <= radius; row += 6) {
    for (let column = -radius; column <= radius; column += 6) {
      const distance = Math.hypot(row, column) / radius;

      if (distance < 1) {
        const size = 1 + Math.round((1 - distance) * 4);
        const shift = (row / 6) % 2 === 0 ? 0 : 3;
        fill(context, color, x + column + shift - size / 2, y + row - size / 2, size, size);
      }
    }
  }
};

export const brickWall = (context: Context, width: number, height: number): void => {
  fill(context, NAVY, 0, 0, width, height);

  for (let row = 0; row * 16 < height; row += 1) {
    const shift = row % 2 === 0 ? 0 : 20;
    fill(context, INK, 0, row * 16, width, 2);

    for (let brick = -1; brick * 40 < width; brick += 1) {
      const x = brick * 40 + shift;
      fill(context, INK, x, row * 16, 2, 16);

      if ((brick * 5 + row * 3) % 7 === 0) {
        fill(context, SLATE, x + 3, row * 16 + 3, 36, 12);
      }

      if ((brick * 3 + row * 11) % 13 === 0) {
        fill(context, DUSK, x + 3, row * 16 + 3, 36, 2);
      }
    }
  }
};

export const wrapText = (value: string, letters: number): ReadonlyArray<string> => {
  const lines: Array<string> = [];
  let line = "";

  for (const word of value.split(" ")) {
    const longer = line === "" ? word : `${line} ${word}`;

    if (longer.length > letters && line !== "") {
      lines.push(line);
      line = word;
    } else {
      line = longer;
    }
  }

  lines.push(line);

  return lines;
};
