import {
  CLOCK_START_MINUTES,
  COMBO_SECONDS,
  CONFETTI_COOLDOWN,
  CONFETTI_DAMAGE,
  CONFETTI_PELLETS,
  CONFETTI_RANGE,
  CONFETTI_SPREAD,
  ENCORE_FULL,
  ENCORE_PER_KO,
  HIT_RADIUS,
  KEYBOARD_ARC,
  KEYBOARD_COOLDOWN,
  KEYBOARD_DAMAGE,
  KEYBOARD_RANGE,
  LUCKY_KO,
  LUCKY_POINTS,
  MAX_MULTIPLIER,
  MERCY_SECONDS,
  PRINTER_ENEMY_DAMAGE,
  PRINTER_PLAYER_DAMAGE,
  PRINTER_RANGE,
  STAPLER_COOLDOWN,
  STAPLER_DAMAGE,
  STAPLER_RANGE,
} from "./config";
import type { EnemyKind, Point } from "./levels";
import {
  burst,
  ENEMY_STATS,
  isInvulnerable,
  PAPER_COLOR,
  random,
  shake,
  showMessage,
  showPopup,
} from "./state";
import type { Enemy, Game, Printer } from "./state";
import { castRay, hasLineOfSight, openSecret } from "./world";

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
  game.sounds.push("secret");
};

const revealSecret = (game: Game, x: number, y: number): void => {
  if (openSecret(game, x, y)) {
    showMessage(game, "You found a secret room!");
    game.sounds.push("secret");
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

export const rewindClock = (game: Game, minutes: number): void => {
  const earliest = Math.min(CLOCK_START_MINUTES, game.minutes);
  game.minutes = Math.max(earliest, game.minutes - minutes);
};

export const hurtPlayer = (game: Game, damage: number): boolean => {
  if (isInvulnerable(game)) {
    return false;
  }

  game.player.health = Math.max(0, game.player.health - damage);
  game.player.mercyTimer = MERCY_SECONDS;
  game.damageFlash = 0.35;
  shake(game, 0.25);
  game.sounds.push("hurt");

  return true;
};

const knockOut = (game: Game, enemy: Enemy): void => {
  const stats = ENEMY_STATS[enemy.kind];
  enemy.health = 0;
  enemy.dead = true;
  enemy.windup = 0;
  game.kills += 1;
  game.combo += 1;
  game.comboTimer = COMBO_SECONDS;
  game.bestCombo = Math.max(game.bestCombo, game.combo);
  const points = stats.points * Math.min(game.combo, MAX_MULTIPLIER);
  game.score += points;
  rewindClock(game, stats.koMinutes);
  showPopup(game, `+${points}  -${stats.koMinutes} MIN`);

  if (game.encoreTimer <= 0) {
    const charged = game.encoreMeter >= ENCORE_FULL;
    game.encoreMeter = Math.min(ENCORE_FULL, game.encoreMeter + ENCORE_PER_KO);

    if (!charged && game.encoreMeter >= ENCORE_FULL) {
      showMessage(game, "Encore ready! Press E");
    }
  }

  game.pickups.push({ kind: stats.drop, x: enemy.x, y: enemy.y, taken: false });
  burst(
    game,
    enemy.x,
    enemy.y,
    (enemy.kind === "ceo" ? 120 : 24) * (game.party ? 4 : 1),
    2.5,
    null,
  );
  shake(game, enemy.kind === "ceo" ? 0.8 : 0.12);
  game.sounds.push("enemyDown");
  const callout = COMBO_CALLOUTS.get(game.combo);

  if (callout !== undefined) {
    showMessage(game, callout);
    game.sounds.push("combo");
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

export const damageEnemy = (
  game: Game,
  enemy: Enemy,
  damage: number,
  source: Point,
  knockback: number,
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
  enemy.health -= damage;
  enemy.hurtTimer = 0.15;
  enemy.awake = true;
  game.hitMarker = 0.15;

  if (enemy.health <= 0) {
    knockOut(game, enemy);

    return;
  }

  burst(game, enemy.x, enemy.y, 3, 1.5, PAPER_COLOR);
  game.sounds.push("hit");
};

export const explodePrinter = (game: Game, printer: Printer): void => {
  if (printer.exploded) {
    return;
  }

  printer.exploded = true;
  burst(game, printer.x, printer.y, 50, 5, PAPER_COLOR);
  shake(game, 0.5);
  game.sounds.push("explosion");

  if (!game.printerJoked) {
    game.printerJoked = true;
    showMessage(game, "PC LOAD LETTER");
  }

  for (const enemy of game.enemies) {
    if (inBlast(game, printer, enemy)) {
      damageEnemy(game, enemy, PRINTER_ENEMY_DAMAGE, printer, 9);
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
    damageEnemy(game, enemyHit, damage, player, knockback);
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
  game.sounds.push("keyboard");
  revealSecretsNear(game, player.x, player.y, 1);

  for (const enemy of game.enemies) {
    if (inReach(enemy)) {
      damageEnemy(game, enemy, KEYBOARD_DAMAGE, player, 7);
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
  game.sounds.push("stapler");
  shoot(game, player.angle, STAPLER_RANGE, STAPLER_DAMAGE, 1.2);
};

export const fireConfetti = (game: Game): void => {
  const { player } = game;

  if (player.confettiCooldown > 0) {
    return;
  }

  if (player.confetti <= 0 && game.encoreTimer <= 0) {
    player.confettiCooldown = CONFETTI_COOLDOWN;
    showMessage(game, "Out of confetti. Managers drop more");
    game.sounds.push("denied");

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
  game.sounds.push("confetti");
  burst(game, player.x + Math.cos(player.angle), player.y + Math.sin(player.angle), 16, 2.5, null);

  for (let pellet = 0; pellet < CONFETTI_PELLETS; pellet += 1) {
    const offset = (pellet / (CONFETTI_PELLETS - 1) - 0.5) * CONFETTI_SPREAD;
    shoot(game, player.angle + offset, CONFETTI_RANGE, CONFETTI_DAMAGE, 1.4);
  }
};
