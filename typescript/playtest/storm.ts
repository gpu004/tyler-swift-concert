import { Effect } from "effect";
import { BODY_RADIUS, CEO_PHASE_HEALTH, LEVEL_SIZE } from "../src/config";
import { createGame, update } from "../src/game";
import { createEnemy, emptyInput } from "../src/state";
import type { Game, Input } from "../src/state";
import { canOccupy } from "../src/world";
import { createWatcher } from "./checks";
import type { Point } from "./navigation";
import { LEVEL_NUMBERS } from "./job-result";

const GAMES = Number(Bun.env["GAMES"] ?? "10000");
const FRAMES = 500;
const LONGEST_FRAME = 0.05;
const WORKERS = Math.max(1, Math.floor(navigator.hardwareConcurrency / 2));
const [first, last, isReplay] = Bun.argv.slice(2);

const createDice = (seed: number): (() => number) => {
  let state = Math.imul(seed, 2_654_435_761) >>> 0;

  return () => {
    state = (state + 1_831_565_813) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);

    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
};

const pickCorner = (
  game: Game,
  roll: () => number,
): { readonly player: Point; readonly enemy: Point } | null => {
  const x = 1 + Math.floor(roll() * (LEVEL_SIZE - 1));
  const y = 1 + Math.floor(roll() * (LEVEL_SIZE - 1));
  const sideX = roll() < 0.5 ? 1 : -1;
  const sideY = roll() < 0.5 ? 1 : -1;
  const near = 0.26 + roll() * 0.3;
  const player = { x: x + sideX * near, y: y - sideY * 0.3 };
  const enemy = { x: x - sideX * 0.3, y: y + sideY * near };

  const isRoom =
    canOccupy(game, player.x, player.y, BODY_RADIUS) &&
    canOccupy(game, enemy.x, enemy.y, BODY_RADIUS);

  return isRoom && roll() < 0.6 ? { player, enemy } : null;
};

const scatter = (game: Game, roll: () => number): void => {
  const { player } = game;

  const corner = pickCorner(game, roll);

  if (corner === null) {
    while (!canOccupy(game, player.x, player.y, BODY_RADIUS) || roll() < 0.5) {
      player.x = 0.5 + Math.floor(roll() * LEVEL_SIZE);
      player.y = 0.5 + Math.floor(roll() * LEVEL_SIZE);
    }
  } else {
    Object.assign(player, corner.player);
    const neighbour = createEnemy(roll() < 0.5 ? "intern" : "manager", 0, 0, true);
    game.enemies.push(Object.assign(neighbour, corner.enemy));
  }

  const boss = game.enemies.find((enemy) => enemy.kind === "ceo");

  if (boss !== undefined && corner === null && roll() < 0.7) {
    player.x = 9.5 + Math.floor(roll() * 5);
    player.y = 14.5 + Math.floor(roll() * 4);
    game.ceo.phase = roll() < 0.5 ? 3 : roll() < 0.5 ? 2 : 1;
    boss.health = (4 - game.ceo.phase) * CEO_PHASE_HEALTH - Math.floor(roll() * 250);
  }

  player.angle = roll() * 20 - 10;
  player.health = 1 + Math.floor(roll() * 200);
  player.staples = Math.floor(roll() * 200);
  player.confetti = Math.floor(roll() * 20);
  player.hasKeycard = roll() < 0.4;
  game.encoreMeter = roll() < 0.3 ? 100 : 0;
};

const garbage = (roll: () => number): Input => ({
  ...emptyInput(),
  forward: roll() * 2.4 - 0.8,
  strafe: roll() * 2 - 1,
  turn: roll() * 2 - 1,
  mouseTurn: roll() < 0.1 ? roll() * 40 - 20 : roll() * 0.4 - 0.2,
  fire: roll() < 0.6,
  confetti: roll() < 0.2,
  dash: roll() < 0.3,
  encore: roll() < 0.2,
  start: roll() < 0.02,
  pause: roll() < 0.004,
});

const playGame = (seed: number): string | null => {
  const roll = createDice(seed);
  const level = Math.floor(roll() * LEVEL_NUMBERS.length);
  const game = createGame(level);
  const watch = createWatcher();
  update(game, { ...emptyInput(), start: true }, 0);
  scatter(game, roll);
  watch(game, 0);
  let input = garbage(roll);

  for (let frame = 0; frame < FRAMES; frame += 1) {
    const dt = roll() < 0.05 ? 0 : roll() * LONGEST_FRAME;
    input = roll() < 0.2 ? garbage(roll) : { ...input, start: false, pause: false };
    update(game, input, dt);
    game.sounds.length = 0;
    const [finding] = watch(game, dt);

    if (finding !== undefined) {
      return `FAIL  ${finding.check} on level ${finding.level}, frame ${frame}: ${finding.detail}\n      bun playtest/storm.ts ${seed} ${seed} replay`;
    }
  }

  return null;
};

const report = (line: string): Promise<number> => Bun.write(Bun.stdout, `${line}\n`);

if (first !== undefined && last !== undefined) {
  const failures: Array<string> = [];

  for (let seed = Number(first); seed <= Number(last); seed += 1) {
    const failure = playGame(seed);

    if (failure !== null) {
      failures.push(failure);
    }
  }

  if (failures.length > 0 || isReplay === "replay") {
    await report(failures.length > 0 ? failures.join("\n") : "ok");
  }
} else {
  const base = Number(first ?? Date.now() % 1_000_000_000);
  const chunk = Math.ceil(GAMES / WORKERS);

  const results = await Effect.runPromise(
    Effect.forEach(
      Array.from({ length: WORKERS }, (_, index) => base + index * chunk),
      (start) =>
        Effect.promise(async () => {
          const child = Bun.spawn(
            ["bun", import.meta.path, String(start), String(start + chunk - 1)],
            { stdout: "pipe" },
          );

          const text = await new Response(child.stdout).text();

          return (await child.exited) === 0 ? text : `FAIL  the worker from ${start} crashed\n`;
        }),
      { concurrency: "unbounded" },
    ),
  );

  const failures = results.join("");
  const count = failures.split("FAIL").length - 1;
  await report(`${failures}${chunk * WORKERS} games from seed ${base}, ${count} failed`);
  process.exitCode = count > 0 ? 1 : 0;
}
