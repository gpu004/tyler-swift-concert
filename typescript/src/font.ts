type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const GLYPHS: ReadonlyMap<string, ReadonlyArray<number>> = new Map([
  ["A", [14, 17, 17, 31, 17, 17, 17]],
  ["B", [30, 17, 17, 30, 17, 17, 30]],
  ["C", [15, 16, 16, 16, 16, 16, 15]],
  ["D", [30, 17, 17, 17, 17, 17, 30]],
  ["E", [31, 16, 16, 30, 16, 16, 31]],
  ["F", [31, 16, 16, 30, 16, 16, 16]],
  ["G", [15, 16, 16, 23, 17, 17, 15]],
  ["H", [17, 17, 17, 31, 17, 17, 17]],
  ["I", [31, 4, 4, 4, 4, 4, 31]],
  ["J", [7, 2, 2, 2, 2, 18, 12]],
  ["K", [17, 18, 20, 24, 20, 18, 17]],
  ["L", [16, 16, 16, 16, 16, 16, 31]],
  ["M", [17, 27, 21, 21, 17, 17, 17]],
  ["N", [17, 25, 25, 21, 19, 19, 17]],
  ["O", [14, 17, 17, 17, 17, 17, 14]],
  ["P", [30, 17, 17, 30, 16, 16, 16]],
  ["Q", [14, 17, 17, 17, 21, 18, 13]],
  ["R", [30, 17, 17, 30, 20, 18, 17]],
  ["S", [15, 16, 16, 14, 1, 1, 30]],
  ["T", [31, 4, 4, 4, 4, 4, 4]],
  ["U", [17, 17, 17, 17, 17, 17, 14]],
  ["V", [17, 17, 17, 17, 17, 10, 4]],
  ["W", [17, 17, 17, 21, 21, 27, 17]],
  ["X", [17, 17, 10, 4, 10, 17, 17]],
  ["Y", [17, 17, 10, 4, 4, 4, 4]],
  ["Z", [31, 1, 2, 4, 8, 16, 31]],
  ["0", [14, 17, 19, 21, 25, 17, 14]],
  ["1", [4, 12, 4, 4, 4, 4, 14]],
  ["2", [14, 17, 1, 2, 4, 8, 31]],
  ["3", [30, 1, 1, 14, 1, 1, 30]],
  ["4", [2, 6, 10, 18, 31, 2, 2]],
  ["5", [31, 16, 16, 30, 1, 1, 30]],
  ["6", [14, 16, 16, 30, 17, 17, 14]],
  ["7", [31, 1, 2, 4, 8, 8, 8]],
  ["8", [14, 17, 17, 14, 17, 17, 14]],
  ["9", [14, 17, 17, 15, 1, 1, 14]],
  [":", [0, 4, 4, 0, 4, 4, 0]],
  [".", [0, 0, 0, 0, 0, 6, 6]],
  [",", [0, 0, 0, 0, 6, 4, 8]],
  ["'", [4, 4, 0, 0, 0, 0, 0]],
  ["-", [0, 0, 0, 31, 0, 0, 0]],
  ["!", [4, 4, 4, 4, 4, 0, 4]],
  ["+", [0, 4, 4, 31, 4, 4, 0]],
  ["/", [1, 2, 2, 4, 8, 8, 16]],
  ["%", [25, 26, 2, 4, 8, 11, 19]],
  ["?", [14, 17, 1, 6, 4, 0, 4]],
  ["\"", [10, 10, 0, 0, 0, 0, 0]],
  ["(", [2, 4, 8, 8, 8, 4, 2]],
  [")", [8, 4, 2, 2, 2, 4, 8]],
  ["*", [0, 21, 14, 31, 14, 21, 0]],
  ["#", [10, 31, 10, 10, 10, 31, 10]],
  ["&", [12, 18, 20, 8, 21, 18, 13]],
  ["=", [0, 0, 31, 0, 31, 0, 0]],
  [">", [8, 4, 2, 1, 2, 4, 8]],
]);

const COLUMNS = 5;
const ROWS = 7;

export const GLYPH_HEIGHT = ROWS;

const advanceFor = (letter: string): number => (letter === " " ? 4 : COLUMNS + 1);

export const textWidth = (value: string, scale = 1): number => {
  let width = -1;

  for (const letter of value) {
    width += advanceFor(letter);
  }

  return width * scale;
};

const stamp = (
  context: Context,
  value: string,
  x: number,
  y: number,
  scaleX: number,
  scaleY: number,
  weight: number,
): void => {
  let left = Math.round(x);
  const top = Math.round(y);

  for (const letter of value.toUpperCase()) {
    for (const [row, bits] of (GLYPHS.get(letter) ?? []).entries()) {
      let start = -1;

      for (let column = 0; column <= COLUMNS; column += 1) {
        const inked = column < COLUMNS && (bits & (16 >> column)) !== 0;

        if (inked && start < 0) {
          start = column;
        } else if (!inked && start >= 0) {
          const width = (column - start) * scaleX + weight;
          context.fillRect(left + start * scaleX, top + row * scaleY, width, scaleY);
          start = -1;
        }
      }
    }

    left += advanceFor(letter) * scaleX;
  }
};

export type Align = "left" | "center" | "right";

const alignedLeft = (x: number, width: number, align: Align): number => {
  if (align === "center") {
    return x - width / 2;
  }

  return align === "right" ? x - width : x;
};

export const drawText = (
  context: Context,
  value: string,
  x: number,
  y: number,
  color: string,
  align: Align = "left",
  scale = 1,
): void => {
  context.fillStyle = color;
  stamp(context, value, alignedLeft(x, textWidth(value, scale), align), y, scale, scale, 0);
};

export const posterWidth = (value: string, scale: number): number => textWidth(value, scale) + 1;

export const posterHeight = (scale: number): number => ROWS * scale * 2;

export const drawPoster = (
  context: Context,
  value: string,
  x: number,
  y: number,
  scale: number,
  color: string,
  shadow: string,
  align: Align = "left",
): void => {
  const left = alignedLeft(x, posterWidth(value, scale), align);
  const weight = Math.max(1, scale - 1);
  context.fillStyle = shadow;
  stamp(context, value, left + scale, y + scale, scale, scale * 2, weight);
  context.fillStyle = color;
  stamp(context, value, left, y, scale, scale * 2, weight);
};
