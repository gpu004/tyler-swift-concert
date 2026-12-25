import {
  BODY_RADIUS,
  BRACELET_MINUTES,
  CONCERT_START_MINUTES,
  GAME_MINUTES_PER_SECOND,
  HR_PREFERRED_DISTANCE,
  LEVEL_SIZE,
  MELEE_RANGE,
  PICKUP_RANGE,
  PLAYER_MAX_HEALTH,
  PLAYER_MAX_STAPLES,
  PLAYER_START_STAPLES,
  SIGHT_RANGE,
} from "../src/config";
import {
  buildFlowField,
  canOccupy,
  castRay,
  ENEMY_STATS,
  formatClock,
  hasLineOfSight,
} from "../src/game";
import type { Enemy, Game, Screen } from "../src/game";
import type { Point } from "./navigation";

export const CHECKS = {
  "body-in-wall": "The player and enemies stay out of solid tiles",
  "stat-out-of-range": "Health stays in 0-100 and staples in 0-200",
  "clock-drift": "The clock moves only by real time, quick syncs and bracelets",
  "melee-through-wall": "Enemies need a clear line to hit the player in melee",
  "keyboard-through-wall": "The player needs a clear line to hit an enemy with the keyboard",
  "one-way-sight": "An enemy that can throw a memo at the player can be shot back",
  "walk-through-enemy": "Living enemies block movement",
  "enemy-stuck": "A chasing enemy that has a route to the player keeps moving",
  "enemy-asleep-in-sight": "An enemy with a clear line within 12 tiles wakes up",
  "pickup-ignored": "A useful pickup within 0.5 tiles is taken",
  "exit-without-keycard": "A level ends only with its keycard",
  "wrong-ending": "The run is lost exactly when health is 0 or the clock reaches 8:00 PM",
  "dirty-restart": "A new run starts with fresh health, staples, clock and kills",
} as const;

export type CheckName = keyof typeof CHECKS;

export const isCheck = (name: string): name is CheckName => Object.hasOwn(CHECKS, name);

export interface Finding {
  readonly check: CheckName;
  readonly detail: string;
  readonly level: number;
  readonly clock: string;
}

interface EnemyRecord {
  readonly x: number;
  readonly y: number;
  readonly health: number;
  readonly meleeCooldown: number;
  readonly memoCooldown: number;
}

interface Snapshot {
  readonly screen: Screen;
  readonly level: number;
  readonly minutes: number;
  readonly staples: number;
  readonly hasKeycard: boolean;
  readonly bracelets: number;
  readonly enemies: ReadonlyArray<EnemyRecord>;
}

interface Anchor extends Point {
  readonly seconds: number;
}

export type Watcher = (game: Game, dt: number) => ReadonlyArray<Finding>;

const STUCK_SECONDS = 3;
const STUCK_DISTANCE = 0.25;

const snapshot = (game: Game): Snapshot => ({
  screen: game.screen,
  level: game.levelIndex,
  minutes: game.minutes,
  staples: game.player.staples,
  hasKeycard: game.player.hasKeycard,
  bracelets: game.pickups.filter((pickup) => pickup.kind === "bracelet" && pickup.taken).length,
  enemies: game.enemies.map(({ x, y, health, meleeCooldown, memoCooldown }) => ({
    x,
    y,
    health,
    meleeCooldown,
    memoCooldown,
  })),
});

const at = (point: Point): string => `(${point.x.toFixed(2)}, ${point.y.toFixed(2)})`;

const isInSight = (game: Game, from: Point): boolean =>
  hasLineOfSight(game, from.x, from.y, game.player.x, game.player.y);

const isShotBlocked = (game: Game, target: Point): boolean => {
  const { player } = game;
  const distance = Math.hypot(target.x - player.x, target.y - player.y);
  const angle = Math.atan2(target.y - player.y, target.x - player.x);

  return castRay(game, player.x, player.y, angle, distance) < distance - BODY_RADIUS;
};

const hasRoute = (game: Game, enemy: Enemy): boolean =>
  (buildFlowField(game)[Math.floor(enemy.y) * LEVEL_SIZE + Math.floor(enemy.x)] ?? -1) >= 0;

const wantsToMove = (game: Game, enemy: Enemy): boolean => {
  const distance = Math.hypot(enemy.x - game.player.x, enemy.y - game.player.y);

  if (enemy.dead || !enemy.awake || distance <= MELEE_RANGE) {
    return false;
  }

  return enemy.kind !== "hr" || distance > HR_PREFERRED_DISTANCE + 1 || !isInSight(game, enemy);
};

export const createWatcher = (): Watcher => {
  let before: Snapshot | null = null;
  let anchors: Array<Anchor> = [];

  return (game, dt) => {
    const found: Array<Finding> = [];
    const { player } = game;
    const previous = before;
    const current = snapshot(game);
    before = current;

    const report = (check: CheckName, detail: string): void => {
      found.push({
        check,
        detail: `${detail}; player at ${at(player)}`,
        level: game.levelIndex + 1,
        clock: formatClock(game.minutes),
      });
    };

    if (previous === null) {
      return found;
    }

    const isOver = game.screen === "won" || game.screen === "lost";
    const isNewRun = previous.screen !== "playing" && previous.screen !== "paused";

    if (isNewRun && game.screen === "playing") {
      const isFresh =
        player.health === PLAYER_MAX_HEALTH &&
        player.staples === PLAYER_START_STAPLES &&
        game.minutes === game.startMinutes &&
        game.kills === 0 &&
        !player.hasKeycard;

      if (!isFresh) {
        report(
          "dirty-restart",
          `health ${player.health}, staples ${player.staples}, kills ${game.kills}`,
        );
      }
    }

    if (previous.screen !== "playing" || (game.screen !== "playing" && !isOver)) {
      anchors = [];

      return found;
    }

    const isLevelDone = previous.level !== current.level || game.screen === "won";

    if (isLevelDone && !previous.hasKeycard) {
      report("exit-without-keycard", `level ${previous.level + 1} ended`);
    }

    if (previous.level !== current.level) {
      anchors = [];

      return found;
    }

    const shouldLose = player.health <= 0 || game.minutes >= CONCERT_START_MINUTES;

    if (game.screen !== "won" && shouldLose !== (game.screen === "lost")) {
      report("wrong-ending", `screen ${game.screen}, health ${player.health}`);
    }

    if (
      !(player.health >= 0 && player.health <= PLAYER_MAX_HEALTH) ||
      !(player.staples >= 0 && player.staples <= PLAYER_MAX_STAPLES)
    ) {
      report("stat-out-of-range", `health ${player.health}, staples ${player.staples}`);
    }

    if (!canOccupy(game, player.x, player.y, BODY_RADIUS)) {
      report("body-in-wall", "the player overlaps a solid tile");
    }

    for (const pickup of game.pickups) {
      const isNear = Math.hypot(pickup.x - player.x, pickup.y - player.y) < PICKUP_RANGE - 0.01;
      const isAlwaysUseful = pickup.kind === "keycard" || pickup.kind === "bracelet";

      if (isNear && !pickup.taken && isAlwaysUseful && !isLevelDone) {
        report("pickup-ignored", `${pickup.kind} at ${at(pickup)}`);
      }
    }

    let expectedMinutes =
      previous.minutes +
      dt * GAME_MINUTES_PER_SECOND -
      (current.bracelets - previous.bracelets) * BRACELET_MINUTES;

    for (const [index, enemy] of game.enemies.entries()) {
      const old = previous.enemies[index];

      if (old === undefined) {
        continue;
      }

      const distance = Math.hypot(enemy.x - player.x, enemy.y - player.y);
      const isClear = isInSight(game, enemy) || isInSight(game, old);
      const name = `${enemy.kind} at ${at(enemy)}`;

      if (enemy.meleeCooldown > old.meleeCooldown) {
        expectedMinutes += ENEMY_STATS[enemy.kind].meleeMinutes;

        if (!isClear) {
          report("melee-through-wall", `${name} hit the player from ${distance.toFixed(2)} tiles`);
        }
      }

      const isThrow = enemy.memoCooldown > old.memoCooldown;

      if (isThrow && isShotBlocked(game, enemy) && isShotBlocked(game, old)) {
        report("one-way-sight", `${name} threw a memo from ${distance.toFixed(2)} tiles`);
      }

      if (enemy.health < old.health && previous.staples === 0 && !isClear) {
        report("keyboard-through-wall", `${name} was hit from ${distance.toFixed(2)} tiles`);
      }

      if (enemy.dead) {
        continue;
      }

      if (!canOccupy(game, enemy.x, enemy.y, BODY_RADIUS)) {
        report("body-in-wall", `${name} overlaps a solid tile`);
      }

      if (distance < BODY_RADIUS) {
        report("walk-through-enemy", `${name} is ${distance.toFixed(2)} tiles from the player`);
      }

      if (!enemy.awake && distance < SIGHT_RANGE - 0.5 && isInSight(game, enemy) && !isLevelDone) {
        report("enemy-asleep-in-sight", name);
      }

      const anchor = anchors[index] ?? { x: enemy.x, y: enemy.y, seconds: 0 };
      const moved = Math.hypot(enemy.x - anchor.x, enemy.y - anchor.y);

      if (!wantsToMove(game, enemy) || moved > STUCK_DISTANCE) {
        anchors[index] = { x: enemy.x, y: enemy.y, seconds: 0 };
        continue;
      }

      const seconds = anchor.seconds + dt;
      const isOverdue = seconds >= STUCK_SECONDS;
      anchors[index] = { ...anchor, seconds: isOverdue ? 0 : seconds };

      if (isOverdue && hasRoute(game, enemy)) {
        const view = isInSight(game, enemy) ? "in sight" : "out of sight";
        report("enemy-stuck", `${name}, player ${view}, has not moved for ${STUCK_SECONDS} s`);
      }
    }

    if (Math.abs(game.minutes - expectedMinutes) > 1e-6) {
      report(
        "clock-drift",
        `expected ${expectedMinutes.toFixed(3)} minutes, got ${game.minutes.toFixed(3)}`,
      );
    }

    return found;
  };
};
