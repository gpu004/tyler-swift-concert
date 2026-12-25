import {
  KEYBOARD_RANGE,
  PLAYER_MAX_HEALTH,
  PLAYER_MAX_STAPLES,
  STAPLER_RANGE,
} from "../src/config";
import { castRay, ENEMY_STATS, emptyInput, hasLineOfSight } from "../src/game";
import type { Enemy, Game, Input, Pickup } from "../src/game";
import type { PickupKind } from "../src/levels";
import { bearingTo, cellOf, distanceTo, findPath, stepToward, turnBy } from "./navigation";
import type { Point } from "./navigation";

export const BOT_STYLES = ["fighter", "collector", "rusher", "gatecrasher"] as const;

export type BotStyle = (typeof BOT_STYLES)[number];

const ENGAGE_RANGE = 10;
const AIM_MARGIN = 0.03;

export const isVisible = (game: Game, target: Point): boolean =>
  hasLineOfSight(game, target.x, target.y, game.player.x, game.player.y);

const nearestThreat = (game: Game): Enemy | undefined =>
  game.enemies
    .filter(
      (enemy) => !enemy.dead && distanceTo(game, enemy) < ENGAGE_RANGE && isVisible(game, enemy),
    )
    .toSorted((left, right) => distanceTo(game, left) - distanceTo(game, right))[0];

const hasShot = (game: Game, enemy: Enemy): boolean => {
  const { player } = game;
  const angle = Math.atan2(enemy.y - player.y, enemy.x - player.x);
  const distance = distanceTo(game, enemy);

  return [-AIM_MARGIN, 0, AIM_MARGIN].every(
    (offset) => castRay(game, player.x, player.y, angle + offset, STAPLER_RANGE) >= distance,
  );
};

const fight = (game: Game, enemy: Enemy, dt: number): Input => {
  const { player } = game;
  const error = bearingTo(game, enemy);
  const distance = distanceTo(game, enemy);
  const width = Math.atan2(ENEMY_STATS[enemy.kind].hitRadius, distance) * 0.8;

  const isArmed = player.staples > 0;
  const turn = turnBy(error, dt);
  const isInReach = isArmed || distance <= KEYBOARD_RANGE;

  return {
    ...emptyInput(),
    turn,
    forward: turn === 0 && (!isInReach || Math.abs(error) >= width) ? 1 : 0,
    fire: turn === 0 && isInReach && Math.abs(error) < width,
  };
};

const isWanted = (game: Game, pickup: Pickup): boolean => {
  if (pickup.taken) {
    return false;
  }

  const isUseful = {
    coffee: game.player.health < PLAYER_MAX_HEALTH,
    staples: game.player.staples < PLAYER_MAX_STAPLES,
    bracelet: true,
    keycard: false,
  } satisfies Record<PickupKind, boolean>;

  return isUseful[pickup.kind];
};

const pathLength = (game: Game, target: Point): number =>
  findPath(game, cellOf(target))?.length ?? Number.POSITIVE_INFINITY;

const nearestExtra = (game: Game): Pickup | undefined =>
  game.pickups
    .filter((pickup) => isWanted(game, pickup) && findPath(game, cellOf(pickup)) !== null)
    .toSorted((left, right) => pathLength(game, left) - pathLength(game, right))[0];

export const exitCell = (game: Game): Point => {
  const y = game.level.tiles.findIndex((row) => row.includes("exit"));
  const x = game.level.tiles[y]?.indexOf("exit") ?? -1;

  return { x, y };
};

const objective = (game: Game, style: BotStyle): Point => {
  if (style === "gatecrasher") {
    return exitCell(game);
  }

  const extra = style === "collector" ? nearestExtra(game) : undefined;

  if (extra !== undefined) {
    return extra;
  }

  const keycard = game.pickups.find((pickup) => pickup.kind === "keycard" && !pickup.taken);

  return keycard ?? exitCell(game);
};

export const decide = (game: Game, style: BotStyle, dt: number): Input => {
  if (game.screen !== "playing") {
    return { ...emptyInput(), start: true };
  }

  const threat = style === "rusher" || style === "gatecrasher" ? undefined : nearestThreat(game);

  if (threat === undefined) {
    return stepToward(game, objective(game, style), dt);
  }

  return hasShot(game, threat) ? fight(game, threat, dt) : stepToward(game, threat, dt);
};
