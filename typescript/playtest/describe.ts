import { formatClock, objectiveOf } from "../src/game";
import type { Tile } from "../src/levels";
import type { Game } from "../src/state";
import { castRay, tileAt } from "../src/world";
import { isVisible } from "./bot";
import { bearingTo, distanceTo } from "./navigation";
import type { Point } from "./navigation";

const TILE_SYMBOLS: Readonly<Record<Tile, string>> = {
  floor: ".",
  concrete: "#",
  cubicle: "C",
  glass: "G",
  whiteboard: "W",
  door: "D",
  secret: "S",
  exit: "E",
};

const HEADINGS = [">", "v", "<", "^"] as const;

const degrees = (radians: number): number => Math.round((radians * 180) / Math.PI);

const where = (game: Game, target: Point): string =>
  `(${target.x.toFixed(1)}, ${target.y.toFixed(1)}) ${distanceTo(game, target).toFixed(1)} tiles, bearing ${degrees(bearingTo(game, target))}`;

const drawMap = (game: Game): string => {
  const cells = game.level.tiles.map((row, y) =>
    row.map((tile, x) =>
      tile === "door" && (game.doors.get(y * row.length + x)?.openness ?? 0) === 1
        ? "/"
        : TILE_SYMBOLS[tile],
    ),
  );

  const place = (point: Point, symbol: string): void => {
    const row = cells[Math.floor(point.y)];

    if (row !== undefined) {
      row[Math.floor(point.x)] = symbol;
    }
  };

  for (const pickup of game.pickups) {
    if (!pickup.taken) {
      place(pickup, pickup.kind.charAt(0));
    }
  }

  for (const printer of game.printers) {
    if (!printer.exploded) {
      place(printer, "P");
    }
  }

  for (const enemy of game.enemies) {
    place(enemy, enemy.dead ? "x" : enemy.kind.charAt(0).toUpperCase());
  }

  const quarter = Math.round(game.player.angle / (Math.PI / 2));
  place(game.player, HEADINGS[((quarter % 4) + 4) % 4] ?? ">");

  return cells.map((row) => row.join("")).join("\n");
};

export const describeGame = (game: Game): string => {
  const { player } = game;

  const enemies = game.enemies
    .filter((enemy) => !enemy.dead && (enemy.awake || isVisible(game, enemy)))
    .map(
      (enemy) =>
        `  ${enemy.kind} ${enemy.health} hp${enemy.dizzyTimer > 0 ? " dizzy" : ""} ${where(game, enemy)}${isVisible(game, enemy) ? "" : ", hidden"}`,
    );

  const ahead = castRay(game, player.x, player.y, player.angle, 24);

  const aheadTile = tileAt(
    game,
    player.x + Math.cos(player.angle) * (ahead + 0.01),
    player.y + Math.sin(player.angle) * (ahead + 0.01),
  );

  return [
    `screen ${game.screen} | level ${game.levelIndex + 1} | ${formatClock(game.minutes)} | health ${player.health} | staples ${player.staples} | shells ${player.confetti} | keycard ${player.hasKeycard ? "yes" : "no"} | kills ${game.kills} | launches ${game.launches} | combo ${game.combo}`,
    `player (${player.x.toFixed(2)}, ${player.y.toFixed(2)}) heading ${degrees(player.angle) % 360}, ${aheadTile} ${ahead.toFixed(1)} tiles ahead`,
    `objective: ${objectiveOf(game).text}`,
    `message: ${game.messageTimer > 0 ? game.message : "none"}${game.lossReason === "" ? "" : ` | ${game.lossReason}`}`,
    `awake or visible enemies: ${enemies.length}`,
    ...enemies,
    drawMap(game),
  ].join("\n");
};
