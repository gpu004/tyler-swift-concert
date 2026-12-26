import { BODY_RADIUS, LEVEL_SIZE } from "./config";
import type { Point, Tile } from "./levels";
import type { Door, Game } from "./state";

export const tileKey = (x: number, y: number): number => Math.floor(y) * LEVEL_SIZE + Math.floor(x);

const tileOrSmashed = (game: Game, x: number, y: number, tile: Tile): Tile =>
  tile === "glass" && game.smashed.has(tileKey(x, y)) ? "floor" : tile;

const isOuter = (x: number, y: number): boolean =>
  x < 1 || y < 1 || x >= LEVEL_SIZE - 1 || y >= LEVEL_SIZE - 1;

export const smashGlass = (game: Game, x: number, y: number): boolean => {
  if (tileAt(game, x, y) !== "glass" || isOuter(x, y)) {
    return false;
  }

  game.smashed.add(tileKey(x, y));

  return true;
};

export const tileAt = (game: Game, x: number, y: number): Tile =>
  tileOrSmashed(game, x, y, game.level.tiles[Math.floor(y)]?.[Math.floor(x)] ?? "concrete");

export const doorAt = (game: Game, x: number, y: number): Door | undefined =>
  game.doors.get(tileKey(x, y));

export const isSolid = (game: Game, x: number, y: number): boolean => {
  const tile = tileAt(game, x, y);

  if (tile === "door" || tile === "secret") {
    return (doorAt(game, x, y)?.openness ?? 0) < 1;
  }

  return tile !== "floor";
};

export const openSecret = (game: Game, x: number, y: number): boolean => {
  const door = doorAt(game, x, y);

  if (tileAt(game, x, y) !== "secret" || door === undefined || door.opening) {
    return false;
  }

  door.opening = true;

  return true;
};

export const canOccupy = (game: Game, x: number, y: number, radius: number): boolean =>
  !isSolid(game, x - radius, y - radius) &&
  !isSolid(game, x + radius, y - radius) &&
  !isSolid(game, x - radius, y + radius) &&
  !isSolid(game, x + radius, y + radius);

interface Body {
  x: number;
  y: number;
}

export const moveBody = (game: Game, body: Body, dx: number, dy: number): void => {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 0.1));

  for (let step = 0; step < steps; step += 1) {
    if (canOccupy(game, body.x + dx / steps, body.y, BODY_RADIUS)) {
      body.x += dx / steps;
    }

    if (canOccupy(game, body.x, body.y + dy / steps, BODY_RADIUS)) {
      body.y += dy / steps;
    }
  }
};

export const castRay = (
  game: Game,
  originX: number,
  originY: number,
  angle: number,
  maxDistance: number,
): number => {
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  let mapX = Math.floor(originX);
  let mapY = Math.floor(originY);
  const deltaX = dirX === 0 ? Number.POSITIVE_INFINITY : Math.abs(1 / dirX);
  const deltaY = dirY === 0 ? Number.POSITIVE_INFINITY : Math.abs(1 / dirY);
  const stepX = dirX < 0 ? -1 : 1;
  const stepY = dirY < 0 ? -1 : 1;
  let sideX = dirX < 0 ? (originX - mapX) * deltaX : (mapX + 1 - originX) * deltaX;
  let sideY = dirY < 0 ? (originY - mapY) * deltaY : (mapY + 1 - originY) * deltaY;
  let distance = 0;

  while (distance < maxDistance) {
    if (sideX < sideY) {
      distance = sideX;
      sideX += deltaX;
      mapX += stepX;
    } else {
      distance = sideY;
      sideY += deltaY;
      mapY += stepY;
    }

    if (isSolid(game, mapX + 0.5, mapY + 0.5)) {
      return Math.min(distance, maxDistance);
    }
  }

  return maxDistance;
};

export const hasLineOfSight = (game: Game, from: Point, to: Point): boolean => {
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const angle = Math.atan2(to.y - from.y, to.x - from.x);

  return castRay(game, from.x, from.y, angle, distance) >= distance;
};

export const hasClearPath = (game: Game, from: Point, to: Point): boolean => {
  const distance = Math.max(0.01, Math.hypot(to.x - from.x, to.y - from.y));
  const sideX = (-(to.y - from.y) / distance) * BODY_RADIUS;
  const sideY = ((to.x - from.x) / distance) * BODY_RADIUS;

  return [-1, 1].every((side) =>
    hasLineOfSight(
      game,
      { x: from.x + sideX * side, y: from.y + sideY * side },
      { x: to.x + sideX * side, y: to.y + sideY * side },
    ),
  );
};

const NEIGHBOURS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

export type FlowField = Int16Array;

export const buildFlowField = (game: Game, target: Point, throughDoors: boolean): FlowField => {
  const field = new Int16Array(LEVEL_SIZE * LEVEL_SIZE).fill(-1);
  const queue = [tileKey(target.x, target.y)];
  field[tileKey(target.x, target.y)] = 0;

  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head] ?? 0;
    const x = current % LEVEL_SIZE;
    const y = Math.floor(current / LEVEL_SIZE);
    const distance = field[current] ?? 0;

    for (const [stepX, stepY] of NEIGHBOURS) {
      const nextX = x + stepX;
      const nextY = y + stepY;
      const next = tileKey(nextX, nextY);

      const open =
        !isSolid(game, nextX, nextY) || (throughDoors && tileAt(game, nextX, nextY) === "door");

      if (open && field[next] === -1) {
        field[next] = distance + 1;
        queue.push(next);
      }
    }
  }

  return field;
};

export const flowDirection = (field: FlowField, from: Point): readonly [number, number] => {
  const x = Math.floor(from.x);
  const y = Math.floor(from.y);
  const here = field[tileKey(x, y)] ?? -1;
  let best = here < 0 ? Number.POSITIVE_INFINITY : here;
  let bestX = x;
  let bestY = y;

  for (const [stepX, stepY] of NEIGHBOURS) {
    const value = field[tileKey(x + stepX, y + stepY)] ?? -1;

    if (value >= 0 && value < best) {
      best = value;
      bestX = x + stepX;
      bestY = y + stepY;
    }
  }

  const dx = bestX + 0.5 - from.x;
  const dy = bestY + 0.5 - from.y;
  const length = Math.hypot(dx, dy);

  return length < 0.001 ? [0, 0] : [dx / length, dy / length];
};
