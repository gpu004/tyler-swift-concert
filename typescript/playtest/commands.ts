import { Result, Schema } from "effect";
import { emptyInput } from "../src/game";
import type { Game, Input } from "../src/game";
import { BOT_STYLES, decide } from "./bot";
import type { BotStyle } from "./bot";
import { bearingTo, distanceTo, stepToward, turnBy } from "./navigation";
import type { Point } from "./navigation";

export const BUTTONS = {
  forward: { forward: 1 },
  back: { forward: -1 },
  left: { strafe: -1 },
  right: { strafe: 1 },
  turnleft: { turn: -1 },
  turnright: { turn: 1 },
  run: { run: true },
  fire: { fire: true },
  use: { use: true },
  start: { start: true },
  pause: { pause: true },
} as const satisfies Readonly<Record<string, Partial<Input>>>;

export type Button = keyof typeof BUTTONS;

const STAGED_ATTACKS = ["melee", "keyboard"] as const;

export type StagedAttack = (typeof STAGED_ATTACKS)[number];

export type Command =
  | { readonly kind: "hold"; readonly buttons: ReadonlyArray<Button>; readonly frames: number }
  | { readonly kind: "bot"; readonly style: BotStyle; readonly frames: number }
  | {
      readonly kind: "stage";
      readonly player: Point;
      readonly enemy: Point;
      readonly attack: StagedAttack;
    }
  | { readonly kind: "goto"; readonly target: Point }
  | { readonly kind: "face"; readonly degrees: number };

export class InvalidCommand extends Schema.TaggedError<InvalidCommand>()(
  "Playtest.InvalidCommand",
  { command: Schema.String },
) {}

export const COMMAND_HELP = [
  "hold <button[+button]> <frames>",
  "wait <frames>",
  "bot <fighter|collector|rusher|gatecrasher> <frames>",
  "goto <column> <row>",
  "face <degrees>",
  "stage <melee|keyboard> <player x> <player y> <enemy x> <enemy y>",
] as const;

const STAGE_FRAMES = 2;
const GOTO_FRAME_LIMIT = 1800;
const FACE_FRAME_LIMIT = 240;

const isButton = (name: string): name is Button => Object.hasOwn(BUTTONS, name);

export const isBotStyle = (name: string): name is BotStyle =>
  BOT_STYLES.some((style) => style === name);

export const parseCommand = (source: string): Result.Result<Command, InvalidCommand> => {
  const [verb = "", first = "", second = ""] = source.trim().split(/\s+/u);
  const invalid = Result.fail(new InvalidCommand({ command: source }));
  const amount = Number(second);
  const isCount = second !== "" && Number.isInteger(amount) && amount >= 0;

  switch (verb) {
    case "wait":
      return /^\d+$/u.test(first)
        ? Result.succeed({ kind: "hold", buttons: [], frames: Number(first) })
        : invalid;
    case "hold": {
      const names = first.split("+");
      const buttons = names.filter(isButton);

      return isCount && buttons.length === names.length
        ? Result.succeed({ kind: "hold", buttons, frames: amount })
        : invalid;
    }
    case "bot":
      return isCount && isBotStyle(first)
        ? Result.succeed({ kind: "bot", style: first, frames: amount })
        : invalid;
    case "goto":
      return isCount && /^\d+$/u.test(first)
        ? Result.succeed({
            kind: "goto",
            target: { x: Number(first) + 0.5, y: amount + 0.5 },
          })
        : invalid;
    case "stage": {
      const attack = STAGED_ATTACKS.find((name) => name === first);
      const [playerX = Number.NaN, playerY = Number.NaN, enemyX = Number.NaN, enemyY = Number.NaN] =
        source.trim().split(/\s+/u).slice(2).map(Number);

      return attack !== undefined && [playerX, playerY, enemyX, enemyY].every(Number.isFinite)
        ? Result.succeed({
            kind: "stage",
            player: { x: playerX, y: playerY },
            enemy: { x: enemyX, y: enemyY },
            attack,
          })
        : invalid;
    }
    case "face":
      return first !== "" && Number.isFinite(Number(first))
        ? Result.succeed({ kind: "face", degrees: Number(first) })
        : invalid;
    default:
      return invalid;
  }
};

const stage = (game: Game, player: Point, enemy: Point, attack: StagedAttack): void => {
  const intern = game.enemies.find(({ kind }) => kind === "intern");

  if (intern === undefined) {
    return;
  }

  const angle = Math.atan2(enemy.y - player.y, enemy.x - player.x);
  Object.assign(intern, { ...enemy, awake: false, meleeCooldown: 0 });
  Object.assign(game.player, { ...player, angle, cooldown: 0 });
  game.enemies = [intern];

  if (attack === "keyboard") {
    game.player.staples = 0;
  }
};

const holdInput = (buttons: ReadonlyArray<Button>, elapsed: number): Input => {
  const input = emptyInput();

  for (const button of buttons) {
    Object.assign(input, BUTTONS[button]);
  }

  return elapsed === 0 ? input : { ...input, use: false, start: false, pause: false };
};

export const nextInput = (
  command: Command,
  game: Game,
  elapsed: number,
  dt: number,
): Input | null => {
  switch (command.kind) {
    case "hold":
      return elapsed < command.frames ? holdInput(command.buttons, elapsed) : null;
    case "bot": {
      const isOver = game.screen === "won" || game.screen === "lost";

      return elapsed < command.frames && !isOver ? decide(game, command.style, dt) : null;
    }
    case "stage": {
      if (elapsed >= STAGE_FRAMES || game.screen !== "playing") {
        return null;
      }

      if (elapsed === 0) {
        stage(game, command.player, command.enemy, command.attack);

        return emptyInput();
      }

      for (const enemy of game.enemies) {
        enemy.awake = command.attack === "melee";
      }

      return { ...emptyInput(), fire: command.attack === "keyboard" };
    }
    case "goto": {
      const isStopped = game.screen !== "playing" || distanceTo(game, command.target) < 0.2;

      return isStopped || elapsed >= GOTO_FRAME_LIMIT ? null : stepToward(game, command.target, dt);
    }
    case "face": {
      const radians = (command.degrees * Math.PI) / 180;

      const error = bearingTo(game, {
        x: game.player.x + Math.cos(radians),
        y: game.player.y + Math.sin(radians),
      });

      const turn = turnBy(error, dt);
      const isDone = turn === 0 || game.screen !== "playing" || elapsed >= FACE_FRAME_LIMIT;

      return isDone ? null : { ...emptyInput(), turn };
    }
    default:
      return command satisfies never;
  }
};
