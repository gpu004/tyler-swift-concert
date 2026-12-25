import { emptyInput } from "../src/state";
import type { Game, Input } from "../src/state";
import { objectiveOf } from "../src/game";
import { buildFlowField, flowDirection, hasLineOfSight } from "../src/world";

const turnTowards = (game: Game, x: number, y: number, limit: number): number => {
  const difference = Math.atan2(y - game.player.y, x - game.player.x) - game.player.angle;
  const wrapped = Math.atan2(Math.sin(difference), Math.cos(difference));

  return Math.max(-limit, Math.min(limit, wrapped));
};

export const playBot = (game: Game): Input => {
  const input = emptyInput();
  const { player } = game;
  const objective = objectiveOf(game);
  const field = buildFlowField(game, objective.target, true);
  const [pathX, pathY] = flowDirection(field, player);

  const [target] = game.enemies
    .filter((enemy) => !enemy.dead && hasLineOfSight(game, player, enemy))
    .toSorted(
      (left, right) =>
        Math.hypot(left.x - player.x, left.y - player.y) -
        Math.hypot(right.x - player.x, right.y - player.y),
    );

  input.start = game.screen !== "playing";
  input.encore = target !== undefined;

  if (target === undefined) {
    input.mouseTurn = turnTowards(game, player.x + pathX, player.y + pathY, 0.12);
  } else {
    const distance = Math.hypot(target.x - player.x, target.y - player.y);
    input.mouseTurn = turnTowards(game, target.x, target.y, 0.09);
    const aimed = Math.abs(turnTowards(game, target.x, target.y, 4)) < 0.35 / Math.max(1, distance);
    input.fire = aimed;
    input.confetti = aimed && distance < 3 && player.confetti > 0;
    input.dash = distance < 1.2;
  }

  const angle = player.angle + input.mouseTurn;
  const holding = target !== undefined && target.kind === "ceo" ? 0.4 : 1;
  input.forward = (pathX * Math.cos(angle) + pathY * Math.sin(angle)) * holding;
  input.strafe = (-pathX * Math.sin(angle) + pathY * Math.cos(angle)) * holding;

  return input;
};
