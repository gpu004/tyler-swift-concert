import {
  BOWL_DAMAGE,
  BOWL_MINUTES,
  BOWL_RANGE,
  CEO_HITSTOP_SECONDS,
  CEO_PHASE_HEALTH,
  CEO_SHIELD_SECONDS,
  CLOCK_START_MINUTES,
  COMBO_SECONDS,
  CONFETTI_COOLDOWN,
  CONFETTI_DAMAGE,
  CONFETTI_PELLETS,
  CONFETTI_RANGE,
  CONFETTI_SPREAD,
  ENCORE_FULL,
  DIZZY_SECONDS,
  ENCORE_PER_KO,
  FLIGHT_SECONDS,
  FLIGHT_SPEED,
  GLASS_MINUTES,
  HIT_RADIUS,
  HITSTOP_SECONDS,
  KEYBOARD_ARC,
  KEYBOARD_COOLDOWN,
  KEYBOARD_DAMAGE,
  KEYBOARD_RANGE,
  LAST_CHANCE_HEALTH,
  LAUNCH_ASSIST,
  LAUNCH_ASSIST_RANGE,
  LAUNCH_POINTS,
  LUCKY_KO,
  LUCKY_POINTS,
  MAX_MULTIPLIER,
  MERCY_SECONDS,
  PITY_HEALTH,
  PITY_SECONDS,
  PRINTER_ENEMY_DAMAGE,
  PRINTER_PLAYER_DAMAGE,
  PRINTER_RANGE,
  STAPLER_COOLDOWN,
  STAPLER_DAMAGE,
  STAPLER_RANGE,
} from "./config";
import type { EnemyKind, PickupKind, Point } from "./levels";
import {
  burst,
  ENEMY_STATS,
  GLASS_COLOR,
  inLaunchRange,
  isInvulnerable,
  PAPER_COLOR,
  playSound,
  random,
  shake,
  showBanner,
  showLabel,
  showMessage,
  showPopup,
} from "./state";
import type { Enemy, Game, Printer } from "./state";
import { castRay, hasLineOfSight, moveBody, openSecret, smashGlass } from "./world";

const COMBO_CALLOUTS: ReadonlyMap<number, string> = new Map([
  [3, "On a roll!"],
  [5, "Synergy!"],
  [8, "Unstoppable!"],
  [12, "Employee of the month!"],
]);

const LAST_WORDS: Readonly<Record<EnemyKind, ReadonlyArray<string>>> = {
  intern: [
    "I'm not even paid for this.",
    "Is this on my CV now?",
    "I was just getting coffee...",
    "Tell my supervisor I tried.",
  ],
  manager: [
    "Let's circle back on this.",
    "Taking this offline.",
    "I'll put time on your calendar.",
    "Who approved this PTO?",
  ],
  hr: [
    "This is going in your file.",
    "Per my last email...",
    "We are a family here!",
    "Please rate this interaction.",
  ],
  ceo: ["My golden parachute!"],
};

export const say = (game: Game, message: string): void => {
  if (game.messageTimer <= 0) {
    showMessage(game, message);
  }
};

const fillEncore = (game: Game): void => {
  if (game.encoreTimer <= 0) {
    game.encoreMeter = ENCORE_FULL;
  }
};

export const awardBonus = (game: Game, points: number, message: string): void => {
  game.score += points;
  fillEncore(game);
  showMessage(game, message);
  showPopup(game, `+${points}`);
  burst(game, game.player.x, game.player.y, 60, 4, null);
  playSound(game, "secret");
};

const revealSecret = (game: Game, x: number, y: number): void => {
  if (openSecret(game, x, y)) {
    showMessage(game, "You found a secret room!");
    playSound(game, "secret");
  }
};

export const revealSecretsNear = (game: Game, x: number, y: number, reach: number): void => {
  for (const [offsetX, offsetY] of [
    [reach, 0],
    [-reach, 0],
    [0, reach],
    [0, -reach],
  ] as const) {
    revealSecret(game, x + offsetX, y + offsetY);
  }
};

export const formatRewind = (minutes: number): string =>
  minutes < 1 ? `-${Math.round(minutes * 60)} SEC` : `-${Math.round(minutes)} MIN`;

export const rewindClock = (game: Game, minutes: number): void => {
  const earliest = Math.min(CLOCK_START_MINUTES, game.minutes);
  game.minutes = Math.max(earliest, game.minutes - minutes);
};

export const hurtPlayer = (game: Game, damage: number): boolean => {
  if (isInvulnerable(game)) {
    return false;
  }

  const least = game.player.health > LAST_CHANCE_HEALTH ? 1 : 0;
  game.player.health = Math.max(least, game.player.health - damage);
  game.player.mercyTimer = MERCY_SECONDS;
  game.damageFlash = 0.35;
  shake(game, 0.25);
  playSound(game, "hurt");

  return true;
};

const chargeEncore = (game: Game): void => {
  if (game.encoreTimer > 0) {
    return;
  }

  const charged = game.encoreMeter >= ENCORE_FULL;
  game.encoreMeter = Math.min(ENCORE_FULL, game.encoreMeter + ENCORE_PER_KO);

  if (!charged && game.encoreMeter >= ENCORE_FULL) {
    showMessage(game, "Encore ready! Press E");
  }
};

const dropFor = (game: Game, enemy: Enemy): PickupKind => {
  if (enemy.kind !== "ceo" && game.player.health <= PITY_HEALTH && game.pityTimer <= 0) {
    game.pityTimer = PITY_SECONDS;

    return "coffee";
  }

  return ENEMY_STATS[enemy.kind].drop;
};

const knockOut = (game: Game, enemy: Enemy, points: number): void => {
  enemy.health = 0;
  enemy.dead = true;
  enemy.windup = 0;
  enemy.dizzyTimer = 0;
  enemy.barkTimer = 0;
  game.kills += 1;
  game.combo += 1;
  game.comboTimer = COMBO_SECONDS;
  game.bestCombo = Math.max(game.bestCombo, game.combo);
  game.score += points;
  chargeEncore(game);
  game.pickups.push({ kind: dropFor(game, enemy), x: enemy.x, y: enemy.y, taken: false });

  burst(
    game,
    enemy.x,
    enemy.y,
    (enemy.kind === "ceo" ? 120 : 24) * (game.party ? 4 : 1),
    2.5,
    null,
  );

  const callout = COMBO_CALLOUTS.get(game.combo);

  if (callout !== undefined) {
    showMessage(game, callout);
    playSound(game, "combo");
  }

  if (game.kills === LUCKY_KO) {
    awardBonus(game, LUCKY_POINTS, "Lucky 13!");
  }

  const words = LAST_WORDS[enemy.kind];
  say(game, words[Math.floor(random(game) * words.length)] ?? "");

  if (enemy.kind === "ceo") {
    showMessage(game, "The CEO is out of office. Grab the keycard!");
  }
};

const pointsFor = (game: Game, enemy: Enemy): number =>
  ENEMY_STATS[enemy.kind].points * Math.min(game.combo + 1, MAX_MULTIPLIER);

const dropDown = (game: Game, enemy: Enemy): void => {
  const points = pointsFor(game, enemy);
  knockOut(game, enemy, points);
  showPopup(game, `+${points}`);
  shake(game, 0.12);
  playSound(game, "enemyDown", enemy);
};

const angleBetween = (left: number, right: number): number =>
  Math.atan2(Math.sin(left - right), Math.cos(left - right));

const assistLaunch = (game: Game, body: Enemy, angle: number): number => {
  let nearest = LAUNCH_ASSIST_RANGE;
  let bend = 0;

  for (const other of game.enemies) {
    const distance = Math.hypot(other.x - body.x, other.y - body.y);

    if (other.dead || other === body || distance >= nearest) {
      continue;
    }

    const turn = angleBetween(Math.atan2(other.y - body.y, other.x - body.x), angle);

    if (Math.abs(turn) <= LAUNCH_ASSIST && hasLineOfSight(game, body, other)) {
      nearest = distance;
      bend = turn;
    }
  }

  return angle + bend;
};

export type Hit = "staple" | "heavy" | "body";

const launch = (game: Game, enemy: Enemy, source: Point, hit: Hit): void => {
  const bowled = hit === "body";
  const minutes = ENEMY_STATS[enemy.kind].koMinutes + (bowled ? BOWL_MINUTES : 0);
  const points = pointsFor(game, enemy) * LAUNCH_POINTS;
  const away = Math.atan2(enemy.y - source.y, enemy.x - source.x);
  const angle = bowled ? away : assistLaunch(game, enemy, away);
  knockOut(game, enemy, points);
  game.launches += 1;
  game.bowlChain = bowled ? game.bowlChain + 1 : 1;
  game.longestBowl = Math.max(game.longestBowl, game.bowlChain);
  enemy.flight = FLIGHT_SECONDS;
  enemy.flightX = Math.cos(angle) * FLIGHT_SPEED;
  enemy.flightY = Math.sin(angle) * FLIGHT_SPEED;
  enemy.knockX = 0;
  enemy.knockY = 0;
  rewindClock(game, minutes);
  showPopup(game, `+${points}  ${formatRewind(minutes)}`);
  showLabel(game, bowled ? `Bowled! x${game.bowlChain}` : "Launched!", enemy, "gold");
  game.hitstop = enemy.kind === "ceo" ? CEO_HITSTOP_SECONDS : HITSTOP_SECONDS;
  shake(game, enemy.kind === "ceo" ? 0.8 : 0.3);
  playSound(game, bowled ? "bowl" : "launch", enemy);
};

const enterLaunchRange = (game: Game, enemy: Enemy): void => {
  enemy.softened = true;
  enemy.dizzyTimer = Math.max(enemy.dizzyTimer, DIZZY_SECONDS);
  enemy.windup = 0;
  playSound(game, "dizzy", enemy);

  if (!game.learnedLaunch) {
    game.learnedLaunch = true;
    showBanner(game, "LAUNCH RANGE", "One solid hit sends them flying", "red");
  }
};

const advanceCeo = (game: Game, enemy: Enemy): void => {
  const { ceo } = game;
  ceo.phase = ceo.phase === 1 ? 2 : 3;
  ceo.shield = CEO_SHIELD_SECONDS;
  ceo.summonTimer = 0;

  for (const kind of ["coffee", "confetti"] as const) {
    game.pickups.push({ kind, x: enemy.x, y: enemy.y, taken: false });
  }

  shake(game, 0.5);
  playSound(game, "alarm");

  if (ceo.phase === 2) {
    showBanner(game, "ALL-HANDS", "Attendance is mandatory", "red");
  } else {
    showBanner(game, "HOSTILE TAKEOVER", "Make him hit a wall", "red");
  }
};

const hurtCeo = (game: Game, enemy: Enemy, damage: number): void => {
  const { ceo } = game;

  if (ceo.shield > 0) {
    return;
  }

  const least = (3 - ceo.phase) * CEO_PHASE_HEALTH;
  enemy.health = Math.max(least, enemy.health - damage * (ceo.crashed > 0 ? 2 : 1));

  if (ceo.phase < 3 && enemy.health <= least) {
    advanceCeo(game, enemy);
  }
};

export const damageEnemy = (
  game: Game,
  enemy: Enemy,
  damage: number,
  source: Point,
  knockback: number,
  hit: Hit,
): void => {
  if (enemy.dead) {
    return;
  }

  const offsetX = enemy.x - source.x;
  const offsetY = enemy.y - source.y;
  const distance = Math.max(0.01, Math.hypot(offsetX, offsetY));
  const push = knockback * ENEMY_STATS[enemy.kind].knockback;
  enemy.knockX += (offsetX / distance) * push;
  enemy.knockY += (offsetY / distance) * push;
  enemy.hurtTimer = 0.15;
  enemy.awake = true;
  game.hitMarker = 0.15;

  if (enemy.kind === "ceo") {
    hurtCeo(game, enemy, damage);
  } else {
    enemy.health -= damage;
  }

  if (enemy.health <= 0) {
    if (hit === "staple" && enemy.kind !== "ceo") {
      dropDown(game, enemy);
    } else {
      launch(game, enemy, source, hit);
    }

    return;
  }

  if (!enemy.softened && inLaunchRange(enemy)) {
    enterLaunchRange(game, enemy);
  }

  burst(game, enemy.x, enemy.y, 3, 1.5, PAPER_COLOR);
  playSound(game, "hit", enemy);
};

const land = (game: Game, body: Enemy): void => {
  body.flight = 0;
  shake(game, 0.12);
  burst(game, body.x, body.y, 10, 2, PAPER_COLOR);
  playSound(game, "thud", body);
};

export const breakGlass = (game: Game, x: number, y: number): boolean => {
  if (!smashGlass(game, x, y)) {
    return false;
  }

  const at = { x: Math.floor(x) + 0.5, y: Math.floor(y) + 0.5 };
  burst(game, at.x, at.y, 40, 4, GLASS_COLOR);
  shake(game, 0.3);
  game.scare = 1;
  playSound(game, "glass", at);

  return true;
};

const GLASS_REACH = 0.35;

const smashAhead = (game: Game, body: Enemy): void => {
  const speed = Math.max(0.01, Math.hypot(body.flightX, body.flightY));
  const x = body.x + (body.flightX / speed) * GLASS_REACH;
  const y = body.y + (body.flightY / speed) * GLASS_REACH;

  if (breakGlass(game, x, y)) {
    rewindClock(game, GLASS_MINUTES);
    showPopup(game, `THROUGH THE GLASS  ${formatRewind(GLASS_MINUTES)}`);
    showLabel(game, "Smash!", body, "blue");
  }
};

const bowlOver = (game: Game, body: Enemy): void => {
  for (const enemy of game.enemies) {
    const near = Math.hypot(enemy.x - body.x, enemy.y - body.y) <= BOWL_RANGE;

    if (near && !enemy.dead && !body.bowled.has(enemy)) {
      body.bowled.add(enemy);
      damageEnemy(game, enemy, BOWL_DAMAGE, body, 6, "body");
    }
  }

  for (const printer of game.printers) {
    if (Math.hypot(printer.x - body.x, printer.y - body.y) <= BOWL_RANGE) {
      explodePrinter(game, printer);
    }
  }
};

const FLIGHT_STEP = 0.1;
const TRAIL_COLOR = 1;

export const flyBody = (game: Game, body: Enemy, dt: number): void => {
  const seconds = Math.min(dt, body.flight);
  const distance = Math.hypot(body.flightX, body.flightY) * seconds;
  const steps = Math.max(1, Math.ceil(distance / FLIGHT_STEP));
  const stepX = (body.flightX * seconds) / steps;
  const stepY = (body.flightY * seconds) / steps;
  body.flight -= seconds;
  burst(game, body.x, body.y, 1, 0.5, TRAIL_COLOR);

  for (let step = 0; step < steps; step += 1) {
    smashAhead(game, body);
    const { x, y } = body;
    moveBody(game, body, stepX, stepY);
    bowlOver(game, body);

    if (Math.hypot(body.x - x, body.y - y) < Math.hypot(stepX, stepY) / 2) {
      land(game, body);

      return;
    }
  }

  if (body.flight <= 0) {
    land(game, body);
  }
};

export const explodePrinter = (game: Game, printer: Printer): void => {
  if (printer.exploded) {
    return;
  }

  printer.exploded = true;
  burst(game, printer.x, printer.y, 50, 5, PAPER_COLOR);
  shake(game, 0.5);
  game.scare = 1;
  playSound(game, "explosion", printer);

  if (!game.printerJoked) {
    game.printerJoked = true;
    showMessage(game, "PC LOAD LETTER");
  }

  for (const enemy of game.enemies) {
    if (inBlast(game, printer, enemy)) {
      damageEnemy(game, enemy, PRINTER_ENEMY_DAMAGE, printer, 9, "heavy");
    }
  }

  if (inBlast(game, printer, game.player)) {
    hurtPlayer(game, PRINTER_PLAYER_DAMAGE);
  }

  for (const other of game.printers) {
    if (inBlast(game, printer, other)) {
      explodePrinter(game, other);
    }
  }
};

const inBlast = (game: Game, printer: Printer, target: Point): boolean =>
  Math.hypot(target.x - printer.x, target.y - printer.y) <= PRINTER_RANGE &&
  hasLineOfSight(game, printer, target);

const shoot = (
  game: Game,
  angle: number,
  range: number,
  damage: number,
  knockback: number,
  hit: Hit,
): void => {
  const { player } = game;
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  let reach = castRay(game, player.x, player.y, angle, range);
  let enemyHit: Enemy | null = null;
  let printerHit: Printer | null = null;

  const distanceAlong = (target: Point, radius: number): number => {
    const offsetX = target.x - player.x;
    const offsetY = target.y - player.y;
    const along = offsetX * dirX + offsetY * dirY;
    const across = Math.abs(offsetY * dirX - offsetX * dirY);

    return along > 0 && across < radius ? along : Number.POSITIVE_INFINITY;
  };

  for (const enemy of game.enemies) {
    const along = distanceAlong(enemy, ENEMY_STATS[enemy.kind].hitRadius);

    if (!enemy.dead && along < reach) {
      enemyHit = enemy;
      reach = along;
    }
  }

  for (const printer of game.printers) {
    const along = distanceAlong(printer, HIT_RADIUS);

    if (!printer.exploded && along < reach) {
      printerHit = printer;
      reach = along;
    }
  }

  if (printerHit !== null) {
    explodePrinter(game, printerHit);
  } else if (enemyHit !== null) {
    damageEnemy(game, enemyHit, damage, player, knockback, hit);
  } else {
    revealSecret(game, player.x + dirX * (reach + 0.05), player.y + dirY * (reach + 0.05));
    burst(
      game,
      player.x + dirX * (reach - 0.1),
      player.y + dirY * (reach - 0.1),
      1,
      1,
      PAPER_COLOR,
    );
  }
};

const cooldownScale = (game: Game): number => (game.encoreTimer > 0 ? 0.5 : 1);

const swingKeyboard = (game: Game): void => {
  const { player } = game;

  const inReach = (target: Point): boolean => {
    const bearing = Math.atan2(target.y - player.y, target.x - player.x) - player.angle;
    const facing = Math.abs(Math.atan2(Math.sin(bearing), Math.cos(bearing)));

    return (
      Math.hypot(target.x - player.x, target.y - player.y) <= KEYBOARD_RANGE &&
      facing < KEYBOARD_ARC &&
      hasLineOfSight(game, player, target)
    );
  };

  player.cooldown = KEYBOARD_COOLDOWN * cooldownScale(game);
  player.attackTimer = 0.2;
  player.weapon = "keyboard";
  playSound(game, "keyboard");
  revealSecretsNear(game, player.x, player.y, 1);

  for (const enemy of game.enemies) {
    if (inReach(enemy)) {
      damageEnemy(game, enemy, KEYBOARD_DAMAGE, player, 7, "heavy");
    }
  }

  for (const printer of game.printers) {
    if (inReach(printer)) {
      explodePrinter(game, printer);
    }
  }
};

export const firePrimary = (game: Game): void => {
  const { player } = game;

  if (player.cooldown > 0) {
    return;
  }

  if (player.staples <= 0 && game.encoreTimer <= 0) {
    swingKeyboard(game);

    return;
  }

  if (game.encoreTimer <= 0) {
    player.staples -= 1;
  }

  player.cooldown = STAPLER_COOLDOWN * cooldownScale(game);
  player.attackTimer = 0.08;
  player.weapon = "stapler";
  playSound(game, "stapler");
  shoot(game, player.angle, STAPLER_RANGE, STAPLER_DAMAGE, 1.2, "staple");
};

export const fireConfetti = (game: Game): void => {
  const { player } = game;

  if (player.confettiCooldown > 0) {
    return;
  }

  if (player.confetti <= 0 && game.encoreTimer <= 0) {
    player.confettiCooldown = CONFETTI_COOLDOWN;
    showMessage(game, "Out of confetti. Managers drop more");
    playSound(game, "denied");

    return;
  }

  if (game.encoreTimer <= 0) {
    player.confetti -= 1;
  }

  player.confettiCooldown = CONFETTI_COOLDOWN * cooldownScale(game);
  player.cooldown = Math.max(player.cooldown, 0.2);
  player.attackTimer = 0.2;
  player.weapon = "confetti";
  shake(game, 0.2);
  playSound(game, "confetti");
  burst(game, player.x + Math.cos(player.angle), player.y + Math.sin(player.angle), 16, 2.5, null);

  for (let pellet = 0; pellet < CONFETTI_PELLETS; pellet += 1) {
    const offset = (pellet / (CONFETTI_PELLETS - 1) - 0.5) * CONFETTI_SPREAD;
    shoot(game, player.angle + offset, CONFETTI_RANGE, CONFETTI_DAMAGE, 1.4, "heavy");
  }
};
