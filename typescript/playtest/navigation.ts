import type { Point } from "../src/levels";
import { emptyInput } from "../src/state";
import type { Game, Input } from "../src/state";
import { buildFlowField, flowDirection } from "../src/world";

export type { Point } from "../src/levels";

const LOOK_SPEED = 9;

export const bearingTo = (game: Game, target: Point): number => {
  const { player } = game;
  const bearing = Math.atan2(target.y - player.y, target.x - player.x) - player.angle;

  return Math.atan2(Math.sin(bearing), Math.cos(bearing));
};

export const lookBy = (error: number, dt: number, speed = LOOK_SPEED): number =>
  Math.max(-speed * dt, Math.min(speed * dt, error));

export const distanceTo = (game: Game, target: Point): number =>
  Math.hypot(target.x - game.player.x, target.y - game.player.y);

export const headingTo = (game: Game, goal: Point): Point => {
  const [x, y] = flowDirection(buildFlowField(game, goal, true), game.player);

  return { x, y };
};

export const moveAlong = (input: Input, angle: number, heading: Point): Input => ({
  ...input,
  forward: heading.x * Math.cos(angle) + heading.y * Math.sin(angle),
  strafe: heading.y * Math.cos(angle) - heading.x * Math.sin(angle),
});

export const stepToward = (game: Game, goal: Point, dt: number, sway = 0): Input => {
  const { player } = game;
  const isSameCell =
    Math.floor(goal.x) === Math.floor(player.x) && Math.floor(goal.y) === Math.floor(player.y);

  const distance = Math.max(0.01, distanceTo(game, goal));

  const heading = isSameCell
    ? { x: (goal.x - player.x) / distance, y: (goal.y - player.y) / distance }
    : headingTo(game, goal);

  const mouseTurn = lookBy(
    bearingTo(game, { x: player.x + heading.x, y: player.y + heading.y }),
    dt,
  );

  return moveAlong({ ...emptyInput(), mouseTurn }, player.angle + mouseTurn + sway, heading);
};
