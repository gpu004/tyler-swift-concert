import { Result, Schema } from "effect";
import { LEVEL_SIZE } from "./config";

export type Tile = "concrete" | "cubicle" | "glass" | "whiteboard" | "door" | "exit" | "floor";

export type EnemyKind = "intern" | "manager" | "hr" | "ceo";

export type PickupKind = "coffee" | "staples" | "keycard" | "bracelet";

export interface Spawn<Kind> {
  readonly kind: Kind;
  readonly x: number;
  readonly y: number;
}

export interface Level {
  readonly name: string;
  readonly exitName: string;
  readonly tiles: ReadonlyArray<ReadonlyArray<Tile>>;
  readonly playerX: number;
  readonly playerY: number;
  readonly enemies: ReadonlyArray<Spawn<EnemyKind>>;
  readonly pickups: ReadonlyArray<Spawn<PickupKind>>;
}

export interface LevelSource {
  readonly name: string;
  readonly exitName: string;
  readonly rows: ReadonlyArray<string>;
}

export const LEVEL_SOURCES: ReadonlyArray<LevelSource> = [
  {
    name: "Floor 42: Open Plan",
    exitName: "elevator",
    rows: [
      "########################",
      "#P.....C.....#.....c...#",
      "#......C..i..#.........#",
      "#..CCC.C.....D....m....#",
      "#......CCCC..#.........#",
      "#..s.........####D######",
      "#CCCC..CCCC..#.........#",
      "#......C.....#..i...s..#",
      "#..i...C..c..#.........#",
      "#......C.....GGGGG..GGG#",
      "###D####.....#.........#",
      "#......#..m..#....h....#",
      "#..c...#.....#.........#",
      "#......D.....D.........#",
      "#..f...#.....#....k....#",
      "########.....#.........#",
      "#WWWW........####D######",
      "#............#.........#",
      "#..i....CC...#..m......#",
      "#.......CC...#.........#",
      "#..s....CC...D.....c...#",
      "#............#.........#",
      "#.....h......#.........E",
      "########################",
    ],
  },
  {
    name: "Floor 21: Meeting Rooms",
    exitName: "elevator",
    rows: [
      "########################",
      "#P..#......h.....#.....#",
      "#...D............D..s..#",
      "#...#..CC....CC..#.....#",
      "##D##..CC.m..CC..###D###",
      "#......CC....CC..#.....#",
      "#..c.............#..m..#",
      "#WWWWWWWW..WWWWWW#.....#",
      "#.....#......#...#.....#",
      "#..i..D..s...D.h.D..c..#",
      "#.....#......#...#.....#",
      "###D###GGGGGG#####GGG###",
      "#......................#",
      "#..m.......f.......i...#",
      "#......................#",
      "#GGG####D#####D####GGGG#",
      "#......#.....#.....#...#",
      "#..h...#..m..#..c..D...#",
      "#......#.....#.....#.k.#",
      "#..s...D.....#.....#...#",
      "#......#.....D..i..#...#",
      "####D###.....#.....##D##",
      "#..............h......E#",
      "########################",
    ],
  },
  {
    name: "Lobby: The Corner Office",
    exitName: "revolving door",
    rows: [
      "########################",
      "#P.......#.......#.....#",
      "#........D...i...D..c..#",
      "#..s.....#.......#.....#",
      "####D#####GGGDGGG###D###",
      "#......................#",
      "#..i..CC........CC..m..#",
      "#.....CC...f....CC.....#",
      "#......................#",
      "#WWWWWWWWWW..WWWWWWWWWW#",
      "#....#..............#..#",
      "#.h..D......h.......D.s#",
      "#....#..............#..#",
      "###D##GGGG#DD#GGGG####D#",
      "#......#........#......#",
      "#..c...#...b....#...m..#",
      "#......D........D......#",
      "#..m...#........#..h...#",
      "#......#...k....#......#",
      "####D#######D#######D###",
      "#.......s......c.......#",
      "#..i.......h.......i...#",
      "#......................#",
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
    case "k":
      return "keycard";
    case "f":
      return "bracelet";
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
  "E",
  ".",
  "P",
  "i",
  "m",
  "h",
  "b",
  "c",
  "s",
  "k",
  "f",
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

        if (symbol === "P") {
          playerX = x + 0.5;
          playerY = y + 0.5;
        }
      }

      tiles.push(tileRow);
    }

    if (playerX < 0) {
      return yield* Result.fail(
        new InvalidLevel({ level: source.name, reason: `missing player start` }),
      );
    }

    return {
      name: source.name,
      exitName: source.exitName,
      tiles,
      playerX,
      playerY,
      enemies,
      pickups,
    };
  });

export const LEVELS: ReadonlyArray<Level> = Result.getOrThrow(
  Result.all(LEVEL_SOURCES.map(parseLevel)),
);
