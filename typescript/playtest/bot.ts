import {
  ENCORE_FULL,
  KEYBOARD_RANGE,
  PLAYER_MAX_CONFETTI,
  PLAYER_MAX_HEALTH,
  PLAYER_MAX_STAPLES,
  SIGHT_RANGE,
} from "../src/config";
import { objectiveOf } from "../src/game";
import type { PickupKind } from "../src/levels";
import { emptyInput, ENEMY_STATS, inLaunchRange } from "../src/state";
import type { Enemy, Game, Input, Pickup } from "../src/state";
import { buildFlowField, hasLineOfSight, isSolid, tileKey } from "../src/world";
import { bearingTo, distanceTo, headingTo, lookBy, moveAlong, stepToward } from "./navigation";
import type { Point } from "./navigation";

export const BOT_STYLES = [
  "launcher",
  "stapler",
  "runner",
  "brawler",
  "camper",
  "hugger",
  "collector",
  "pacifist",
  "gatecrasher",
] as const;

export type BotStyle = (typeof BOT_STYLES)[number];

export interface Skill {
  readonly look: number;
  readonly wobble: number;
  readonly reaction: number;
  readonly seed: number;
}

export const STEADY: Skill = { look: 9, wobble: 0, reaction: 0, seed: 0 };

const DASH_REACH = 3;
const CONFETTI_REACH = 5;
const CROWD_REACH = 3.5;
const CORNER_REACH = 5;

export const isVisible = (game: Game, target: Point): boolean =>
  hasLineOfSight(game, game.player, target);

const noise = (seed: number, step: number): number => {
  const value = Math.sin(seed * 127.1 + step * 311.7) * 43_758.5453;

  return value - Math.floor(value);
};

const threatsTo = (game: Game): ReadonlyArray<Enemy> =>
  game.enemies
    .filter(
      (enemy) => !enemy.dead && distanceTo(game, enemy) < SIGHT_RANGE && isVisible(game, enemy),
    )
    .toSorted((left, right) => distanceTo(game, left) - distanceTo(game, right));

const isWanted = (game: Game, pickup: Pickup): boolean => {
  const isUseful = {
    coffee: game.player.health < PLAYER_MAX_HEALTH,
    staples: game.player.staples < PLAYER_MAX_STAPLES,
    confetti: game.player.confetti < PLAYER_MAX_CONFETTI,
    bracelet: true,
    keycard: false,
    vinyl: false,
    cat: true,
  } satisfies Record<PickupKind, boolean>;

  return !pickup.taken && isUseful[pickup.kind];
};

const nearestExtra = (game: Game): Pickup | undefined => {
  const field = buildFlowField(game, game.player, true);
  const steps = (pickup: Pickup): number => field[tileKey(pickup.x, pickup.y)] ?? -1;

  return game.pickups
    .filter((pickup) => isWanted(game, pickup) && steps(pickup) >= 0)
    .toSorted((left, right) => steps(left) - steps(right))[0];
};

const nearestCorner = (game: Game): Point | undefined => {
  const corners: Array<Point> = [];
  const { x, y } = game.player;

  for (let row = Math.floor(y) - CORNER_REACH; row <= y + CORNER_REACH; row += 1) {
    for (let column = Math.floor(x) - CORNER_REACH; column <= x + CORNER_REACH; column += 1) {
      const isCorner =
        !isSolid(game, column, row) &&
        isSolid(game, column - 1, row) !== isSolid(game, column + 1, row) &&
        isSolid(game, column, row - 1) !== isSolid(game, column, row + 1);

      const corner = { x: column + 0.5, y: row + 0.5 };

      if (isCorner && isVisible(game, corner)) {
        corners.push(corner);
      }
    }
  }

  return corners.toSorted((left, right) => distanceTo(game, left) - distanceTo(game, right))[0];
};

const goalOf = (game: Game, style: BotStyle, threat: Enemy | undefined): Point => {
  if (style === "gatecrasher") {
    return game.level.exit;
  }

  if (threat !== undefined && style === "camper") {
    return game.player;
  }

  if (threat !== undefined && style === "hugger") {
    return nearestCorner(game) ?? game.player;
  }

  const extra = style === "collector" && !game.elevatorCalled ? nearestExtra(game) : undefined;

  return extra ?? objectiveOf(game).target;
};

const chooseAttack = (
  game: Game,
  style: BotStyle,
  threats: ReadonlyArray<Enemy>,
  target: Enemy,
): Partial<Input> => {
  const { player } = game;
  const distance = distanceTo(game, target);
  const width = Math.atan2(ENEMY_STATS[target.kind].hitRadius, distance) * 0.8;
  const error = Math.abs(bearingTo(game, target));
  const isAimed = error < width;
  const isArmed = player.staples > 0 || distance <= KEYBOARD_RANGE;

  if (style === "stapler" || style === "camper" || style === "hugger") {
    return { fire: isAimed && isArmed };
  }

  const canDash = player.dashCooldown <= 0 && distance < DASH_REACH && error < 0.3;

  if (style === "brawler") {
    return { dash: canDash, fire: isAimed && player.staples === 0 };
  }

  const isCrowded = threats.filter((enemy) => distanceTo(game, enemy) < CROWD_REACH).length >= 3;
  const isLoaded = player.confetti > 0 && player.confettiCooldown <= 0 && isAimed;
  const isReady = inLaunchRange(target);
  const confetti = isLoaded && distance < CONFETTI_REACH && (isReady || isCrowded);

  return {
    encore: threats.length >= 2 && game.encoreMeter >= ENCORE_FULL,
    dash: isReady && canDash,
    confetti: confetti && !(isReady && canDash),
    fire: isAimed && isArmed && (!isReady || target.kind === "ceo" || distance > DASH_REACH + 2),
  };
};

const headingFor = (game: Game, style: BotStyle, target: Enemy, goal: Point): Point => {
  const distance = Math.max(0.01, distanceTo(game, target));
  const toward = {
    x: (target.x - game.player.x) / distance,
    y: (target.y - game.player.y) / distance,
  };

  if (style === "brawler" && distance > 1) {
    return headingTo(game, target);
  }

  if (target.kind === "ceo" && style !== "camper" && style !== "hugger") {
    const side = Math.sin(game.time * 0.8) > 0 ? 1 : -1;
    const pull = distance > 5 ? 0.6 : -0.3;

    return { x: -toward.y * side + toward.x * pull, y: toward.x * side + toward.y * pull };
  }

  return headingTo(game, goal);
};

const isPeaceful = (style: BotStyle): boolean =>
  style === "runner" || style === "pacifist" || style === "gatecrasher";

export const decide = (game: Game, style: BotStyle, dt: number, skill = STEADY): Input => {
  if (game.screen !== "playing") {
    return { ...emptyInput(), start: true };
  }

  const { player } = game;
  const threats = isPeaceful(style) ? [] : threatsTo(game);
  const [target] = threats;
  const goal = goalOf(game, style, target);

  if (target === undefined) {
    const sway = (noise(skill.seed + 3, Math.floor(game.time * 3)) - 0.5) * skill.wobble;
    const input = stepToward(game, goal, dt, sway);

    return { ...input, dash: style === "runner" && Math.abs(input.mouseTurn) < 0.02 };
  }

  const beat = Math.floor(game.time * 4);
  const drift = (noise(skill.seed, beat) - 0.5) * skill.wobble;
  const mouseTurn = lookBy(bearingTo(game, target) + drift, dt, skill.look);
  const hesitates = noise(skill.seed + 7, Math.floor(game.time * 2)) < skill.reaction;
  const attack = hesitates ? {} : chooseAttack(game, style, threats, target);
  const input = { ...emptyInput(), mouseTurn, ...attack };

  if (attack.dash === true) {
    return { ...input, forward: 1 };
  }

  return moveAlong(input, player.angle + mouseTurn, headingFor(game, style, target, goal));
};
