import { BODY_RADIUS, LEVEL_SIZE, PLAYER_TURN_SPEED } from "../src/config";
import { doorAt, emptyInput, tileAt } from "../src/game";
import type { Game, Input } from "../src/game";

export interface Point {
  readonly x: number;
  readonly y: number;
}

const DOOR_REACH = 1.3;
const AIM_TO_WALK = 0.35;
const LANE_WIDTH = BODY_RADIUS * 0.6;

const centre = (cell: Point): Point => ({ x: cell.x + 0.5, y: cell.y + 0.5 });

export const cellOf = (point: Point): Point => ({
  x: Math.floor(point.x),
  y: Math.floor(point.y),
});

const cellKey = (cell: Point): number => cell.y * LEVEL_SIZE + cell.x;

const isSameCell = (left: Point, right: Point): boolean => left.x === right.x && left.y === right.y;

export const bearingTo = (game: Game, target: Point): number => {
  const { player } = game;
  const bearing = Math.atan2(target.y - player.y, target.x - player.x) - player.angle;

  return Math.atan2(Math.sin(bearing), Math.cos(bearing));
};

export const turnBy = (error: number, dt: number): number =>
  Math.abs(error) <= (PLAYER_TURN_SPEED * dt) / 2 ? 0 : Math.sign(error);

export const distanceTo = (game: Game, target: Point): number =>
  Math.hypot(target.x - game.player.x, target.y - game.player.y);

const neighbours = (cell: Point): ReadonlyArray<Point> => [
  { x: cell.x + 1, y: cell.y },
  { x: cell.x - 1, y: cell.y },
  { x: cell.x, y: cell.y + 1 },
  { x: cell.x, y: cell.y - 1 },
];

export const findPath = (game: Game, goal: Point): ReadonlyArray<Point> | null => {
  const start = cellOf(game.player);
  const cameFrom = new Map<number, Point>([[cellKey(start), start]]);
  const queue = [start];

  for (const current of queue) {
    if (isSameCell(current, goal)) {
      const path: Array<Point> = [];

      for (
        let cell = current;
        !isSameCell(cell, start);
        cell = cameFrom.get(cellKey(cell)) ?? start
      ) {
        path.unshift(cell);
      }

      return path;
    }

    for (const next of neighbours(current)) {
      const tile = tileAt(game, next.x, next.y);
      const isOpen = tile === "floor" || tile === "door" || isSameCell(next, goal);

      if (isOpen && !cameFrom.has(cellKey(next))) {
        cameFrom.set(cellKey(next), current);
        queue.push(next);
      }
    }
  }

  return null;
};

const walkTo = (game: Game, target: Point, dt: number): Input => {
  const error = bearingTo(game, target);

  return {
    ...emptyInput(),
    turn: turnBy(error, dt),
    forward: Math.abs(error) < AIM_TO_WALK ? 1 : 0,
    run: distanceTo(game, target) > 0.6,
  };
};

const pressUse = (game: Game, target: Point, dt: number): Input => {
  const error = bearingTo(game, target);
  const turn = turnBy(error, dt);

  return { ...emptyInput(), turn, use: turn === 0 };
};

export const stepToward = (game: Game, goal: Point, dt: number): Input => {
  const goalCell = cellOf(goal);
  const [next] = findPath(game, goalCell) ?? [];

  if (next === undefined) {
    return walkTo(game, goal, dt);
  }

  const here = centre(cellOf(game.player));
  const target = centre(next);
  const tile = tileAt(game, next.x, next.y);

  const isBlocked =
    tile === "exit" || (tile === "door" && (doorAt(game, next.x, next.y)?.openness ?? 1) < 1);

  if (isBlocked) {
    if (distanceTo(game, target) > DOOR_REACH) {
      return walkTo(game, here, dt);
    }

    return doorAt(game, next.x, next.y)?.opening === true
      ? emptyInput()
      : pressUse(game, target, dt);
  }

  const drift =
    next.x === Math.floor(game.player.x)
      ? Math.abs(game.player.x - here.x)
      : Math.abs(game.player.y - here.y);

  return walkTo(game, drift > LANE_WIDTH ? here : target, dt);
};
