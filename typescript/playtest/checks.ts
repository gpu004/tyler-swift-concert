import {
  BODY_RADIUS,
  BOWL_MINUTES,
  BRACELET_MINUTES,
  CAT_HEALTH,
  CEO_HITSTOP_SECONDS,
  CEO_PHASE_HEALTH,
  CLOCK_START_MINUTES,
  CONCERT_START_MINUTES,
  FLIGHT_SECONDS,
  GAME_MINUTES_PER_SECOND,
  GLASS_MINUTES,
  HR_PREFERRED_DISTANCE,
  KEYBOARD_RANGE,
  LAST_CHANCE_HEALTH,
  LEVEL_SIZE,
  MELEE_RANGE,
  PICKUP_RANGE,
  PLAYER_MAX_CONFETTI,
  PLAYER_MAX_HEALTH,
  PLAYER_MAX_STAPLES,
  PLAYER_START_STAPLES,
  RETRY_MAX_HEALTH,
  SIGHT_RANGE,
  STAPLES_AMMO,
} from "../src/config";
import { formatClock } from "../src/game";
import { ENEMY_STATS } from "../src/state";
import type { Ceo, Enemy, Game, Screen } from "../src/state";
import { buildFlowField, canOccupy, castRay, hasLineOfSight, tileKey } from "../src/world";
import type { Point } from "./navigation";

export const CHECKS = {
  "body-in-wall": "The player, enemies and flying bodies stay out of solid tiles",
  "stat-out-of-range": "Health, staples, shells and positions stay in bounds",
  "clock-drift": "The clock moves only by real time, quick syncs, launches, glass and bracelets",
  "melee-through-wall": "Enemies need a clear line to hit the player in melee",
  "keyboard-through-wall": "The player needs a clear line to hit an enemy with the keyboard",
  "one-way-sight": "An enemy that can throw a memo at the player can be shot back",
  "enemy-stuck": "A chasing enemy that has a route to the player keeps moving",
  "enemy-asleep-in-sight": "An enemy with a clear line within 12 tiles wakes up",
  "pickup-ignored": "A useful pickup within reach is taken",
  "pickup-twice": "A pickup is taken once and gives its ammo once",
  "exit-without-keycard": "A level ends only with its keycard",
  "elevator-early": "An elevator floor ends only once the elevator has arrived",
  "wrong-ending": "The run is lost exactly when health is 0 or the clock reaches 8:00 PM",
  "dirty-restart": "A new run starts with fresh health, staples, clock and kills",
  "one-shot": "A hit taken with more than 20 health leaves at least 1",
  "ceo-phase-skipped": "The CEO goes through all three phases in order",
  "outer-glass-broken": "Glass in the outer wall holds",
  "endless-flight": "A launched body lands and hitstop ends",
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
  readonly body: Enemy;
  readonly x: number;
  readonly y: number;
  readonly health: number;
  readonly dead: boolean;
  readonly meleeCooldown: number;
  readonly memoCooldown: number;
}

interface Snapshot {
  readonly screen: Screen;
  readonly level: number;
  readonly retries: number;
  readonly minutes: number;
  readonly wasFrozen: boolean;
  readonly health: number;
  readonly staples: number;
  readonly launches: number;
  readonly smashed: number;
  readonly blown: number;
  readonly memos: number;
  readonly charge: number;
  readonly phase: Ceo["phase"];
  readonly hasKeycard: boolean;
  readonly hasElevator: boolean;
  readonly taken: ReadonlyArray<boolean>;
  readonly enemies: ReadonlyArray<EnemyRecord>;
}

interface Anchor extends Point {
  readonly seconds: number;
}

export type Watcher = (game: Game, dt: number) => ReadonlyArray<Finding>;

const STUCK_SECONDS = 3;
const STUCK_DISTANCE = 0.25;
const PUSHED_DISTANCE = 0.05;
const QUEUE_DISTANCE = 0.8;
const MOST_LAUNCH_MINUTES = ENEMY_STATS.manager.koMinutes + BOWL_MINUTES;

const snapshot = (game: Game): Snapshot => ({
  screen: game.screen,
  level: game.levelIndex,
  retries: game.retries,
  minutes: game.minutes,
  wasFrozen: game.hitstop > 0,
  health: game.player.health,
  staples: game.player.staples,
  launches: game.launches,
  smashed: game.smashed.size,
  blown: game.printers.filter((printer) => printer.exploded).length,
  memos: game.memos.length,
  charge: game.ceo.charge,
  phase: game.ceo.phase,
  hasKeycard: game.player.hasKeycard,
  hasElevator: game.elevatorCalled && game.elevatorTimer <= 0,
  taken: game.pickups.map((pickup) => pickup.taken),
  enemies: game.enemies.map((body) => ({
    body,
    x: body.x,
    y: body.y,
    health: body.health,
    dead: body.dead,
    meleeCooldown: body.meleeCooldown,
    memoCooldown: body.memoCooldown,
  })),
});

const at = (point: Point): string => `(${point.x.toFixed(2)}, ${point.y.toFixed(2)})`;

const isInSight = (game: Game, from: Point): boolean => hasLineOfSight(game, from, game.player);

const isShotBlocked = (game: Game, target: Point): boolean => {
  const { player } = game;
  const distance = Math.hypot(target.x - player.x, target.y - player.y);
  const angle = Math.atan2(target.y - player.y, target.x - player.x);

  return castRay(game, player.x, player.y, angle, distance) < distance - BODY_RADIUS;
};

const wantsToMove = (game: Game, enemy: Enemy): boolean => {
  const distance = Math.hypot(enemy.x - game.player.x, enemy.y - game.player.y);
  const isBusy = enemy.windup > 0 || enemy.dizzyTimer > 0;

  if (enemy.dead || !enemy.awake || isBusy || distance <= MELEE_RANGE + 0.3) {
    return false;
  }

  return enemy.kind !== "hr" || distance > HR_PREFERRED_DISTANCE + 1 || !isInSight(game, enemy);
};

const isQueueing = (game: Game, enemy: Enemy): boolean =>
  game.enemies.some(
    (other) =>
      other !== enemy &&
      !other.dead &&
      other.awake &&
      Math.hypot(other.x - enemy.x, other.y - enemy.y) < QUEUE_DISTANCE,
  );

const isOuterTile = (key: number): boolean => {
  const x = key % LEVEL_SIZE;
  const y = Math.floor(key / LEVEL_SIZE);

  return x === 0 || y === 0 || x === LEVEL_SIZE - 1 || y === LEVEL_SIZE - 1;
};

type Report = (check: CheckName, detail: string) => void;

const checkStats = (game: Game, previous: Snapshot, report: Report): void => {
  const { player } = game;
  const inRange =
    player.health >= 0 &&
    player.health <= RETRY_MAX_HEALTH + CAT_HEALTH &&
    player.staples >= 0 &&
    player.staples <= PLAYER_MAX_STAPLES &&
    player.confetti >= 0 &&
    player.confetti <= PLAYER_MAX_CONFETTI;

  const isFinite = [player.x, player.y, player.angle, game.minutes, game.score].every(
    Number.isFinite,
  );

  if (!inRange || !isFinite) {
    report(
      "stat-out-of-range",
      `health ${player.health}, staples ${player.staples}, shells ${player.confetti}`,
    );
  }

  if (previous.health > LAST_CHANCE_HEALTH && player.health <= 0) {
    report("one-shot", `health went from ${previous.health} to ${player.health} in a frame`);
  }

  if (!canOccupy(game, player.x, player.y, BODY_RADIUS)) {
    report("body-in-wall", "the player overlaps a solid tile");
  }

  if ([...game.smashed].some(isOuterTile)) {
    report("outer-glass-broken", "a pane in the outer wall is gone");
  }

  if (game.hitstop > CEO_HITSTOP_SECONDS) {
    report("endless-flight", `hitstop is ${game.hitstop.toFixed(2)} s`);
  }
};

const checkPickups = (
  game: Game,
  previous: Snapshot,
  isLevelDone: boolean,
  report: Report,
): void => {
  const { player } = game;
  let refills = 0;

  for (const [index, pickup] of game.pickups.entries()) {
    const isNear = Math.hypot(pickup.x - player.x, pickup.y - player.y) < PICKUP_RANGE - 0.01;
    const isAlwaysUseful = pickup.kind === "keycard" || pickup.kind === "bracelet";
    const wasTaken = previous.taken[index];

    if (pickup.kind === "staples" && pickup.taken && wasTaken !== true) {
      refills += 1;
    }

    if (wasTaken === true && !pickup.taken) {
      report("pickup-twice", `${pickup.kind} at ${at(pickup)} came back`);
    }

    if (
      wasTaken === false &&
      isNear &&
      !pickup.taken &&
      isAlwaysUseful &&
      !isLevelDone &&
      !previous.wasFrozen &&
      game.hitstop <= 0 &&
      isInSight(game, pickup)
    ) {
      report("pickup-ignored", `${pickup.kind} at ${at(pickup)}`);
    }
  }

  if (player.staples - previous.staples > refills * STAPLES_AMMO) {
    report("pickup-twice", `staples rose by ${player.staples - previous.staples}`);
  }
};

const checkCeo = (game: Game, previous: Snapshot, report: Report): void => {
  const boss = game.enemies.find((enemy) => enemy.kind === "ceo");
  const { phase } = game.ceo;

  if (boss === undefined) {
    return;
  }

  const least = (3 - phase) * CEO_PHASE_HEALTH;
  const isNewPhase = phase !== previous.phase;
  const hasCarried = isNewPhase && boss.health !== least + CEO_PHASE_HEALTH;

  if (
    hasCarried ||
    phase - previous.phase > 1 ||
    boss.health < least ||
    (boss.dead && previous.phase < 3)
  ) {
    report("ceo-phase-skipped", `phase ${phase} with ${boss.health} health`);
  }
};

const checkClock = (game: Game, previous: Snapshot, dt: number, report: Report): void => {
  const boss = game.enemies.some((enemy) => enemy.kind === "ceo" && enemy.dead)
    ? ENEMY_STATS.ceo.koMinutes
    : 0;
  const bracelets = game.pickups.filter(
    (pickup, index) => pickup.kind === "bracelet" && pickup.taken && previous.taken[index] !== true,
  ).length;

  const syncs = game.enemies.reduce((total, enemy, index) => {
    const old = previous.enemies[index];
    const hasStruck = old !== undefined && enemy.meleeCooldown > old.meleeCooldown;

    return total + (hasStruck ? ENEMY_STATS[enemy.kind].meleeMinutes : 0);
  }, 0);

  const launches = game.launches - previous.launches;
  const latest = previous.minutes + dt * GAME_MINUTES_PER_SECOND + syncs;
  const won =
    launches * MOST_LAUNCH_MINUTES +
    (launches > 0 ? boss : 0) +
    (game.smashed.size - previous.smashed) * GLASS_MINUTES +
    bracelets * BRACELET_MINUTES;

  const earliest = Math.max(
    Math.min(CLOCK_START_MINUTES, previous.minutes),
    previous.minutes - won,
  );

  if (game.minutes > latest + 1e-6 || game.minutes < earliest - 1e-6) {
    report(
      "clock-drift",
      `went from ${previous.minutes.toFixed(3)} to ${game.minutes.toFixed(3)} minutes`,
    );
  }
};

export const createWatcher = (): Watcher => {
  let before: Snapshot | null = null;
  let anchors: Array<Anchor> = [];
  const oversleeping = new Set<number>();

  const checkEnemies = (
    game: Game,
    previous: Snapshot,
    dt: number,
    isLevelDone: boolean,
    report: Report,
  ): void => {
    const { player } = game;
    const isSwing = player.weapon === "keyboard" && player.attackTimer === 0.2;
    const isQuiet =
      game.launches === previous.launches &&
      game.printers.filter((printer) => printer.exploded).length === previous.blown;

    const strikes: Array<{ readonly isClear: boolean; readonly detail: string }> = [];
    const field = buildFlowField(game, player, false);

    for (const [index, enemy] of game.enemies.entries()) {
      const old = previous.enemies[index];

      if (old?.body !== enemy) {
        continue;
      }

      const distance = Math.hypot(enemy.x - player.x, enemy.y - player.y);
      const isClear =
        isInSight(game, enemy) ||
        isInSight(game, old) ||
        Math.hypot(enemy.x - old.x, enemy.y - old.y) > PUSHED_DISTANCE;
      const name = `${enemy.kind} at ${at(enemy)}`;

      if (enemy.meleeCooldown > old.meleeCooldown) {
        strikes.push({
          isClear,
          detail: `${name} hit the player from ${distance.toFixed(2)} tiles`,
        });
      }

      const isThrow = enemy.memoCooldown > old.memoCooldown;

      if (isThrow && isShotBlocked(game, enemy) && isShotBlocked(game, old)) {
        report("one-way-sight", `${name} threw a memo from ${distance.toFixed(2)} tiles`);
      }

      if (
        isSwing &&
        isQuiet &&
        enemy.health < old.health &&
        distance <= KEYBOARD_RANGE &&
        !isClear
      ) {
        report("keyboard-through-wall", `${name} was hit from ${distance.toFixed(2)} tiles`);
      }

      if (!canOccupy(game, enemy.x, enemy.y, BODY_RADIUS)) {
        report("body-in-wall", `${name} overlaps a solid tile`);
      }

      if (enemy.flight > FLIGHT_SECONDS) {
        report("endless-flight", `${name} has ${enemy.flight.toFixed(2)} s of flight left`);
      }

      if (enemy.dead) {
        continue;
      }

      const isOversleeping =
        !enemy.awake &&
        distance < SIGHT_RANGE - 0.5 &&
        isInSight(game, enemy) &&
        !isLevelDone &&
        !previous.wasFrozen &&
        game.hitstop <= 0 &&
        game.grace <= 0;

      if (isOversleeping && oversleeping.has(index)) {
        report("enemy-asleep-in-sight", name);
      }

      if (isOversleeping) {
        oversleeping.add(index);
      } else {
        oversleeping.delete(index);
      }

      const anchor = anchors[index] ?? { x: enemy.x, y: enemy.y, seconds: 0 };
      const moved = Math.hypot(enemy.x - anchor.x, enemy.y - anchor.y);

      const hasRoute = (field[tileKey(enemy.x, enemy.y)] ?? -1) >= 0;

      if (!wantsToMove(game, enemy) || !hasRoute || moved > STUCK_DISTANCE) {
        anchors[index] = { x: enemy.x, y: enemy.y, seconds: 0 };
        continue;
      }

      const seconds = anchor.seconds + dt;
      const isOverdue = seconds >= STUCK_SECONDS;
      anchors[index] = { ...anchor, seconds: isOverdue ? 0 : seconds };

      if (isOverdue && !isQueueing(game, enemy)) {
        const view = isInSight(game, enemy) ? "in sight" : "out of sight";
        report("enemy-stuck", `${name}, player ${view}, has not moved for ${STUCK_SECONDS} s`);
      }
    }

    const isStruck =
      player.health < previous.health &&
      isQuiet &&
      previous.charge <= 0 &&
      game.memos.length >= previous.memos;

    const [strike] = strikes;

    if (isStruck && strike !== undefined && strikes.every(({ isClear }) => !isClear)) {
      report("melee-through-wall", strike.detail);
    }
  };

  return (game, dt) => {
    const found: Array<Finding> = [];
    const { player } = game;
    const previous = before;
    const current = snapshot(game);
    before = current;

    const report: Report = (check, detail) => {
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
    const isNewRun = previous.screen === "title" || previous.screen === "won";

    if (isNewRun && game.screen === "playing") {
      const isFresh =
        player.health === PLAYER_MAX_HEALTH &&
        player.staples === PLAYER_START_STAPLES &&
        game.minutes === game.startMinutes &&
        game.kills === 0 &&
        game.launches === 0 &&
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
      oversleeping.clear();

      if (!previous.hasElevator) {
        report("elevator-early", `level ${previous.level + 1} ended`);
      }

      return found;
    }

    const shouldLose = player.health <= 0 || game.minutes >= CONCERT_START_MINUTES;

    if (game.screen !== "won" && shouldLose !== (game.screen === "lost")) {
      report("wrong-ending", `screen ${game.screen}, health ${player.health}`);
    }

    checkStats(game, previous, report);
    checkPickups(game, previous, isLevelDone, report);
    checkCeo(game, previous, report);
    checkClock(game, previous, dt, report);
    checkEnemies(game, previous, dt, isLevelDone, report);

    return found;
  };
};
