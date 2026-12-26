import { Result, Schema } from "effect";
import { LEVEL_SIZE } from "./config";

export type Tile =
  | "concrete"
  | "cubicle"
  | "glass"
  | "whiteboard"
  | "door"
  | "secret"
  | "exit"
  | "floor";

export type EnemyKind = "intern" | "manager" | "hr" | "ceo";

export type PickupKind =
  | "coffee"
  | "staples"
  | "confetti"
  | "keycard"
  | "bracelet"
  | "vinyl"
  | "cat";

export interface Spawn<Kind> {
  readonly kind: Kind;
  readonly x: number;
  readonly y: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Level {
  readonly name: string;
  readonly exitName: string;
  readonly dark: boolean;
  readonly tiles: ReadonlyArray<ReadonlyArray<Tile>>;
  readonly playerX: number;
  readonly playerY: number;
  readonly enemies: ReadonlyArray<Spawn<EnemyKind>>;
  readonly pickups: ReadonlyArray<Spawn<PickupKind>>;
  readonly printers: ReadonlyArray<Point>;
  readonly replyAll: ReadonlyArray<Point>;
  readonly exit: Point;
}

export interface LevelSource {
  readonly name: string;
  readonly exitName: string;
  readonly dark: boolean;
  readonly rows: ReadonlyArray<string>;
}

export const LEVEL_SOURCES: ReadonlyArray<LevelSource> = [
  {
    name: "Floor 42: Open Plan",
    exitName: "elevator",
    dark: false,
    rows: [
      "########################",
      "#P.....C.....#..x..c...#",
      "#......C..i..#.i.....m.#",
      "#..CCC.C..i..D.........#",
      "#.i....CCCC..#...i..x..#",
      "#..s.....i...####D######",
      "#CCCC..CCCC..#.........#",
      "#......C..x..#..i...s..#",
      "#..i.x.C..c..#....i....#",
      "#......C.....GGGGG..GGG#",
      "###D####..i..#.........#",
      "#vS....#..m..#r...h...r#",
      "##.c...#.....#...x.....#",
      "#..a...D.....D...i.....#",
      "#..f...#.i...#....k....#",
      "########.....#.........#",
      "#WWWW........####D######",
      "#....x...i...#.........#",
      "#..i....CC...#..m...x..#",
      "#.......CC...#....i....#",
      "#..s....CC...D..r..c...#",
      "#....i.......#....a....#",
      "#.....h......#....r....E",
      "########################",
    ],
  },
  {
    name: "Floor 33: Server Room",
    exitName: "elevator",
    dark: false,
    rows: [
      "########################",
      "#P....#...x....#.......#",
      "#.....D...i....D..i..a.#",
      "#..s..#..h...i.#.....i.#",
      "###D###GGGDGGGG###D#####",
      "#......................#",
      "#.CC.CC.CC.CC.CC.CC.CC.#",
      "#.CC.CC.CC.CC.CC.CC.CC.#",
      "#...i......x......i....#",
      "#.CC.CC.CC.CC.CC.CC.CC.#",
      "#.CC.CC.CC.CC.CC.CC.CC.#",
      "#....m...i....i...h....#",
      "#.CC.CC.CC.CC.CC.CC.CC.#",
      "#.CC.CC.CC.CC.CC.CC.CC.#",
      "#.x....i....f...i...x..#",
      "###D####D#######D####D##",
      "#r..i..#...m.r.#.....r.#",
      "#..a...#.c...i.#..h....#",
      "#..x...D...s...D..i..c.#",
      "#....k.#..i....#.......#",
      "#r.....#.....r.#.r...m.#",
      "########....x..D....####",
      "#vS.i.....r....#......E#",
      "########################",
    ],
  },
  {
    name: "Floor 21: Meeting Rooms",
    exitName: "elevator",
    dark: false,
    rows: [
      "########################",
      "#P..#...i..h..i..#.x.Sv#",
      "#...D............D..s.##",
      "#...#..CC....CC..#...i.#",
      "##D##..CC.m..CC..###D###",
      "#......CC....CC..#.....#",
      "#.ic...i..x......#.im..#",
      "#WWWWWWWW..WWWWWW#.....#",
      "#.....#......#...#..a..#",
      "#..i..D..s...D.h.D..c..#",
      "#.a...#.i..i.#.x.#.....#",
      "###D###GGGGGG#####GGG###",
      "#...i..............x...#",
      "#..m.......f..h....i...#",
      "#...i..x......i..m.....#",
      "#GGG####D#####D####GGGG#",
      "#......#.....#.....#...#",
      "#..h.i.#..m..#..c..D...#",
      "#..x...#..i..#.i...#.k.#",
      "#..s...D..a..#..x..#...#",
      "#......#.....D..i..#...#",
      "####D###.....#.....##D##",
      "#..r.....r..r..h.r....E#",
      "########################",
    ],
  },
  {
    name: "Floor 13: This Floor Does Not Exist",
    exitName: "elevator",
    dark: true,
    rows: [
      "########################",
      "#P...C....i...C....#..r#",
      "#....C..CCCC..C.s..D.a.#",
      "#.s..C..C..C..C....#..r#",
      "#..CCC..C.hC..CCC..#####",
      "#.......C..C.......i...#",
      "#..i....CC.C..i........#",
      "#CCCC..........CCCCCC..#",
      "#...C..x...i...C....C..#",
      "#...C......C...C.m.....#",
      "#.c.D..CCCCCC..C..x.C..#",
      "#...C..C....C..CCCCCC..#",
      "#CCCC..C.n..C......i...#",
      "#..i...C....D..i.......#",
      "#......CCCCCC......CCCC#",
      "#.x..........i..x..C..##",
      "#....CCCC..CCCC....D.Sv#",
      "#..h.C..i....mC..r.C..##",
      "#....C.r..k...C....CCCC#",
      "#....C....f...C..i.....#",
      "#..i.CCCC..CCCC........#",
      "#.......i..........x.r.#",
      "#r....x.......h.......E#",
      "########################",
    ],
  },
  {
    name: "Lobby: The Corner Office",
    exitName: "revolving door",
    dark: false,
    rows: [
      "########################",
      "#P.......#.x...i.#..a..#",
      "#........D...i...D..c..#",
      "#..s..a..#..i....#.....#",
      "####D#####GGGDGGG###D###",
      "#....i.........i.......#",
      "#..i..CC...m....CC..m..#",
      "#.....CC.x.f..x.CC..i..#",
      "#..i...........i.......#",
      "#WWWWWWWWWW..WWWWWWWWWW#",
      "#....#..i........i..#..#",
      "#.h..D......h.......D.s#",
      "#.c..#..x...m.....x.#.a#",
      "###D##GGGG#DD#GGGG####D#",
      "#......#r......r#......#",
      "#..c.i.#...b....#...m..#",
      "#..a...D........D..i...#",
      "#..m...#........#..h.c.#",
      "#.i....#r..s...r#.i....#",
      "####D#######D#######D###",
      "#.......s......c....x..#",
      "##.i.......h.......i...#",
      "#vSx..i.........i......#",
      "###########E############",
    ],
  },
];

const tileFor = (symbol: string): Tile => {
  switch (symbol) {
    case "#":
      return "concrete";
    case "C":
      return "cubicle";
    case "G":
      return "glass";
    case "W":
      return "whiteboard";
    case "D":
      return "door";
    case "S":
      return "secret";
    case "E":
      return "exit";
    default:
      return "floor";
  }
};

const enemyFor = (symbol: string): EnemyKind | null => {
  switch (symbol) {
    case "i":
      return "intern";
    case "m":
      return "manager";
    case "h":
      return "hr";
    case "b":
      return "ceo";
    default:
      return null;
  }
};

const pickupFor = (symbol: string): PickupKind | null => {
  switch (symbol) {
    case "c":
      return "coffee";
    case "s":
      return "staples";
    case "a":
      return "confetti";
    case "k":
      return "keycard";
    case "f":
      return "bracelet";
    case "v":
      return "vinyl";
    case "n":
      return "cat";
    default:
      return null;
  }
};

const KNOWN_SYMBOLS = new Set([
  "#",
  "C",
  "G",
  "W",
  "D",
  "S",
  "E",
  ".",
  "P",
  "i",
  "m",
  "h",
  "b",
  "c",
  "s",
  "a",
  "k",
  "f",
  "v",
  "n",
  "x",
  "r",
]);

export class InvalidLevel extends Schema.TaggedError<InvalidLevel>()("Levels.InvalidLevel", {
  level: Schema.String,
  reason: Schema.String,
}) {}

export const parseLevel = (source: LevelSource): Result.Result<Level, InvalidLevel> =>
  Result.gen(function* () {
    if (source.rows.length !== LEVEL_SIZE) {
      return yield* Result.fail(
        new InvalidLevel({
          level: source.name,
          reason: `expected ${LEVEL_SIZE} rows, got ${source.rows.length}`,
        }),
      );
    }

    const tiles: Array<Array<Tile>> = [];
    const enemies: Array<Spawn<EnemyKind>> = [];
    const pickups: Array<Spawn<PickupKind>> = [];
    const printers: Array<Point> = [];
    const replyAll: Array<Point> = [];
    let exit: Point | null = null;
    let playerX = -1;
    let playerY = -1;

    for (const [y, row] of source.rows.entries()) {
      if (row.length !== LEVEL_SIZE) {
        return yield* Result.fail(
          new InvalidLevel({ level: source.name, reason: `row ${y} has ${row.length} columns` }),
        );
      }

      const tileRow: Array<Tile> = [];

      for (const [x, symbol] of Array.from(row).entries()) {
        if (!KNOWN_SYMBOLS.has(symbol)) {
          return yield* Result.fail(
            new InvalidLevel({
              level: source.name,
              reason: `unknown symbol "${symbol}" at ${x},${y}`,
            }),
          );
        }

        tileRow.push(tileFor(symbol));
        const enemy = enemyFor(symbol);
        const pickup = pickupFor(symbol);

        if (enemy !== null) {
          enemies.push({ kind: enemy, x: x + 0.5, y: y + 0.5 });
        }

        if (pickup !== null) {
          pickups.push({ kind: pickup, x: x + 0.5, y: y + 0.5 });
        }

        switch (symbol) {
          case "P":
            playerX = x + 0.5;
            playerY = y + 0.5;
            break;
          case "E":
            exit = { x: x + 0.5, y: y + 0.5 };
            break;
          case "x":
            printers.push({ x: x + 0.5, y: y + 0.5 });
            break;
          case "r":
            replyAll.push({ x: x + 0.5, y: y + 0.5 });
            break;
          default:
            break;
        }
      }

      tiles.push(tileRow);
    }

    if (playerX < 0) {
      return yield* Result.fail(
        new InvalidLevel({ level: source.name, reason: `missing player start` }),
      );
    }

    if (exit === null) {
      return yield* Result.fail(new InvalidLevel({ level: source.name, reason: `missing exit` }));
    }

    return {
      name: source.name,
      exitName: source.exitName,
      dark: source.dark,
      tiles,
      playerX,
      playerY,
      enemies,
      pickups,
      printers,
      replyAll,
      exit,
    };
  });

export const LEVELS: ReadonlyArray<Level> = Result.getOrThrow(
  Result.all(LEVEL_SOURCES.map(parseLevel)),
);
