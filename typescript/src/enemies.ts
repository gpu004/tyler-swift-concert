import {
  BARK_GAP,
  BODY_RADIUS,
  CEO_ALL_HANDS_FAN,
  CHARGE_COOLDOWN,
  CHARGE_CRASH_SECONDS,
  CHARGE_DAMAGE,
  CHARGE_RANGE,
  CHARGE_SECONDS,
  CHARGE_SPEED,
  CHARGE_WINDUP,
  ENEMY_SPACING,
  HR_PREFERRED_DISTANCE,
  KNOCKBACK_DECAY,
  MELEE_RANGE,
  MELEE_REACH,
  MELEE_WINDUP,
  MEMO_FAN_STEP,
  MEMO_RADIUS,
  MEMO_SPEED,
  RETURN_RANGE,
  RETURNED_MEMO_DAMAGE,
  SIGHT_RANGE,
  SUMMON_COUNT,
  SUMMON_MAX_INTERNS,
  SUMMON_SECONDS,
} from "./config";
import { breakGlass, damageEnemy, explodePrinter, flyBody, hurtPlayer } from "./combat";
import type { EnemyKind } from "./levels";
import {
  burst,
  createEnemy,
  ENEMY_STATS,
  PAPER_COLOR,
  playSound,
  random,
  shake,
  showBanner,
  showLabel,
  showMessage,
  showPopup,
  speak,
} from "./state";
import type { Enemy, EnemyStats, Game, Memo } from "./state";
import {
  buildFlowField,
  flowDirection,
  hasClearPath,
  hasLineOfSight,
  isSolid,
  moveBody,
} from "./world";
import type { FlowField } from "./world";

const WAKE_WORDS: Readonly<Record<EnemyKind, ReadonlyArray<string>>> = {
  intern: ["Can you sign this?", "Is this the queue?", "Got a sec?", "I have questions!"],
  manager: ["Quick sync?", "Got a minute?", "Leaving early?", "Let's align."],
  hr: ["We need to talk.", "Per policy...", "Survey time!", "Badge, please."],
  ceo: ["Nobody leaves before eight."],
};

const wakeUp = (game: Game, enemy: Enemy): void => {
  enemy.awake = true;

  if (game.barkGap > 0 && enemy.kind !== "ceo") {
    return;
  }

  game.barkGap = BARK_GAP;
  const words = WAKE_WORDS[enemy.kind];
  speak(enemy, words[Math.floor(random(game) * words.length)] ?? "");
  playSound(game, "bark", enemy);
};

const spawnIntern = (game: Game, x: number, y: number): void => {
  game.enemies.push(createEnemy("intern", x, y, true));
  burst(game, x, y, 14, 2, null);
};

export const replyAll = (game: Game): void => {
  for (const point of game.level.replyAll) {
    spawnIntern(game, point.x, point.y);
  }

  shake(game, 0.3);
  playSound(game, "alarm");
  showBanner(game, "REPLY-ALL", "Everybody heard about it", "red");
};

const throwMemos = (game: Game, enemy: Enemy, stats: EnemyStats): void => {
  const aim = Math.atan2(game.player.y - enemy.y, game.player.x - enemy.x);
  const count = enemy.kind === "ceo" && game.ceo.phase > 1 ? CEO_ALL_HANDS_FAN : stats.memoFan;
  enemy.memoCooldown = stats.memoCooldown;
  enemy.attackTimer = 0.3;
  playSound(game, "memo", enemy);

  for (let index = 0; index < count; index += 1) {
    const angle = aim + (index - (count - 1) / 2) * MEMO_FAN_STEP;
    game.memos.push({
      x: enemy.x,
      y: enemy.y,
      dx: Math.cos(angle) * MEMO_SPEED,
      dy: Math.sin(angle) * MEMO_SPEED,
      damage: stats.memoDamage,
      returned: false,
      alive: true,
    });
  }
};

const strike = (game: Game, enemy: Enemy, stats: EnemyStats, distance: number): void => {
  enemy.meleeCooldown = stats.meleeCooldown;
  enemy.attackTimer = 0.25;

  if (distance > MELEE_REACH || !hurtPlayer(game, stats.meleeDamage)) {
    return;
  }

  if (stats.meleeMinutes > 0) {
    game.minutes += stats.meleeMinutes;
    showMessage(game, `"Got a minute for a quick sync?" +${stats.meleeMinutes} min`);
  }
};

const attack = (
  game: Game,
  enemy: Enemy,
  stats: EnemyStats,
  distance: number,
  sees: boolean,
  dt: number,
): void => {
  if (enemy.windup > 0) {
    enemy.windup -= dt;

    if (enemy.windup <= 0) {
      strike(game, enemy, stats, sees ? distance : Number.POSITIVE_INFINITY);
    }

    return;
  }

  if (stats.meleeDamage > 0 && sees && distance <= MELEE_RANGE && enemy.meleeCooldown <= 0) {
    enemy.windup = MELEE_WINDUP;

    return;
  }

  if (stats.memoDamage > 0 && sees && enemy.memoCooldown <= 0 && distance > MELEE_RANGE) {
    throwMemos(game, enemy, stats);
  }
};

const chaseDirection = (
  game: Game,
  enemy: Enemy,
  stats: EnemyStats,
  distance: number,
  sees: boolean,
  field: FlowField,
): readonly [number, number] => {
  const towardX = (game.player.x - enemy.x) / Math.max(0.01, distance);
  const towardY = (game.player.y - enemy.y) / Math.max(0.01, distance);

  if (sees && stats.keepsDistance && distance < HR_PREFERRED_DISTANCE + 0.5) {
    const side = Math.sin(game.time * 1.5 + enemy.memoCooldown) > 0 ? 0.7 : -0.7;
    const away = distance < HR_PREFERRED_DISTANCE - 0.5 ? 0.7 : 0;

    return [-towardY * side - towardX * away, towardX * side - towardY * away];
  }

  if (sees && distance <= MELEE_RANGE * 0.8) {
    return [0, 0];
  }

  return sees && hasClearPath(game, enemy, game.player)
    ? [towardX, towardY]
    : flowDirection(field, enemy);
};

const summonInterns = (game: Game, dt: number): void => {
  const { ceo, level } = game;
  ceo.summonTimer -= dt;

  if (ceo.summonTimer > 0) {
    return;
  }

  ceo.summonTimer = SUMMON_SECONDS;

  for (let index = 0; index < SUMMON_COUNT; index += 1) {
    const living = game.enemies.filter((enemy) => enemy.kind === "intern" && !enemy.dead);
    const point = level.replyAll[ceo.summonCount % level.replyAll.length];

    if (living.length < SUMMON_MAX_INTERNS && point !== undefined) {
      spawnIntern(game, point.x, point.y);
      ceo.summonCount += 1;
    }
  }
};

const crash = (game: Game, enemy: Enemy): void => {
  const { ceo } = game;
  ceo.charge = 0;
  ceo.crashed = CHARGE_CRASH_SECONDS;
  enemy.dizzyTimer = CHARGE_CRASH_SECONDS;
  shake(game, 0.6);
  burst(game, enemy.x, enemy.y, 30, 3, PAPER_COLOR);
  showLabel(game, "Crashed! Hit him!", enemy, "gold");
  playSound(game, "thud", enemy);
};

const CHARGE_STEP = 0.1;
const CHARGE_REACH = 0.4;

const runCharge = (game: Game, enemy: Enemy, dt: number): void => {
  const { ceo, player } = game;
  const seconds = Math.min(dt, ceo.charge);
  const steps = Math.max(1, Math.ceil((CHARGE_SPEED * seconds) / CHARGE_STEP));
  const length = (CHARGE_SPEED * seconds) / steps;
  ceo.charge -= seconds;
  enemy.walkPhase += seconds * 20;

  for (let step = 0; step < steps; step += 1) {
    breakGlass(game, enemy.x + ceo.chargeX * CHARGE_REACH, enemy.y + ceo.chargeY * CHARGE_REACH);
    const { x, y } = enemy;
    moveBody(game, enemy, ceo.chargeX * length, ceo.chargeY * length);

    if (Math.hypot(enemy.x - x, enemy.y - y) < length / 2) {
      crash(game, enemy);

      return;
    }
  }

  for (const printer of game.printers) {
    if (Math.hypot(printer.x - enemy.x, printer.y - enemy.y) <= CHARGE_RANGE) {
      explodePrinter(game, printer);
    }
  }

  if (
    Math.hypot(player.x - enemy.x, player.y - enemy.y) <= CHARGE_RANGE &&
    hasLineOfSight(game, enemy, player)
  ) {
    hurtPlayer(game, CHARGE_DAMAGE);
  }
};

const isCharging = (game: Game, enemy: Enemy): boolean =>
  enemy.kind === "ceo" && (game.ceo.chargeWindup > 0 || game.ceo.charge > 0);

const updateCharge = (
  game: Game,
  enemy: Enemy,
  distance: number,
  sees: boolean,
  dt: number,
): void => {
  const { ceo, player } = game;

  if (ceo.charge > 0) {
    runCharge(game, enemy, dt);

    return;
  }

  if (ceo.chargeWindup > 0) {
    ceo.chargeWindup -= dt;

    if (ceo.chargeWindup <= 0) {
      const angle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
      ceo.charge = CHARGE_SECONDS;
      ceo.chargeX = Math.cos(angle);
      ceo.chargeY = Math.sin(angle);
      ceo.chargeCooldown = CHARGE_COOLDOWN;
    }

    return;
  }

  ceo.chargeCooldown = Math.max(0, ceo.chargeCooldown - dt);

  if (sees && distance > 2 && ceo.chargeCooldown <= 0 && enemy.windup <= 0) {
    ceo.chargeWindup = CHARGE_WINDUP;
    speak(enemy, "MEETING. NOW.");
    playSound(game, "charge", enemy);
  }
};

const updateCeo = (game: Game, enemy: Enemy, distance: number, sees: boolean, dt: number): void => {
  const { ceo } = game;
  ceo.shield = Math.max(0, ceo.shield - dt);
  ceo.crashed = Math.max(0, ceo.crashed - dt);

  if (ceo.phase > 1) {
    summonInterns(game, dt);
  }

  if (ceo.phase === 3 && enemy.dizzyTimer <= 0) {
    updateCharge(game, enemy, distance, sees, dt);
  }
};

const separate = (game: Game): void => {
  const active = game.enemies.filter((enemy) => enemy.awake && !enemy.dead);

  for (const other of active) {
    for (const enemy of active) {
      if (enemy === other) {
        break;
      }

      const offsetX = other.x - enemy.x;
      const offsetY = other.y - enemy.y;
      const distance = Math.hypot(offsetX, offsetY);

      if (distance >= ENEMY_SPACING) {
        continue;
      }

      const push = ENEMY_SPACING - distance;
      const pushX = distance < 0.01 ? push : (offsetX / distance) * push;
      const pushY = distance < 0.01 ? 0 : (offsetY / distance) * push;
      moveBody(game, other, pushX, pushY);
    }
  }
};

export const updateEnemies = (game: Game, dt: number): void => {
  const { player } = game;
  const field = buildFlowField(game, player, false);

  game.barkGap = Math.max(0, game.barkGap - dt);

  for (const enemy of game.enemies) {
    const stats = ENEMY_STATS[enemy.kind];
    enemy.hurtTimer = Math.max(0, enemy.hurtTimer - dt);
    enemy.attackTimer = Math.max(0, enemy.attackTimer - dt);
    enemy.barkTimer = Math.max(0, enemy.barkTimer - dt);
    enemy.dizzyTimer = Math.max(0, enemy.dizzyTimer - dt);

    if (enemy.flight > 0) {
      flyBody(game, enemy, dt);
      continue;
    }

    if (Math.abs(enemy.knockX) + Math.abs(enemy.knockY) > 0.05) {
      moveBody(game, enemy, enemy.knockX * dt, enemy.knockY * dt);
      const decay = Math.max(0, 1 - KNOCKBACK_DECAY * dt);
      enemy.knockX *= decay;
      enemy.knockY *= decay;
    }

    if (enemy.dead) {
      continue;
    }

    enemy.meleeCooldown = Math.max(0, enemy.meleeCooldown - dt);
    enemy.memoCooldown = Math.max(0, enemy.memoCooldown - dt);
    const distance = Math.hypot(player.x - enemy.x, player.y - enemy.y);
    const sees = distance < SIGHT_RANGE && hasLineOfSight(game, enemy, player);

    if (!enemy.awake && sees && game.grace <= 0) {
      wakeUp(game, enemy);
    }

    if (!enemy.awake) {
      continue;
    }

    if (enemy.kind === "ceo") {
      updateCeo(game, enemy, distance, sees, dt);
    }

    if (enemy.dizzyTimer > 0 || isCharging(game, enemy)) {
      continue;
    }

    if (enemy.windup <= 0) {
      const [moveX, moveY] = chaseDirection(game, enemy, stats, distance, sees, field);

      if (moveX !== 0 || moveY !== 0) {
        moveBody(game, enemy, moveX * stats.speed * dt, moveY * stats.speed * dt);
        enemy.walkPhase += dt * stats.speed * 2;
      }
    }

    attack(game, enemy, stats, distance, sees, dt);
  }

  separate(game);
};

const returnToSender = (game: Game, memo: Memo): void => {
  let angle = Math.atan2(-memo.dy, -memo.dx);
  let nearest = SIGHT_RANGE;

  for (const enemy of game.enemies) {
    const distance = Math.hypot(enemy.x - memo.x, enemy.y - memo.y);

    if (!enemy.dead && ENEMY_STATS[enemy.kind].memoDamage > 0 && distance < nearest) {
      nearest = distance;
      angle = Math.atan2(enemy.y - memo.y, enemy.x - memo.x);
    }
  }

  memo.returned = true;
  memo.dx = Math.cos(angle) * MEMO_SPEED * 2;
  memo.dy = Math.sin(angle) * MEMO_SPEED * 2;
};

export const updateMemos = (game: Game, dt: number): void => {
  const { player } = game;

  for (const memo of game.memos) {
    memo.x += memo.dx * dt;
    memo.y += memo.dy * dt;

    if (isSolid(game, memo.x, memo.y)) {
      memo.alive = false;
      burst(game, memo.x - memo.dx * dt, memo.y - memo.dy * dt, 3, 1, PAPER_COLOR);
      continue;
    }

    if (memo.returned) {
      const target = game.enemies.find(
        (enemy) =>
          !enemy.dead &&
          Math.hypot(enemy.x - memo.x, enemy.y - memo.y) < ENEMY_STATS[enemy.kind].hitRadius,
      );

      if (target !== undefined) {
        memo.alive = false;
        damageEnemy(game, target, RETURNED_MEMO_DAMAGE, player, 6, "heavy");
      }

      continue;
    }

    const distance = Math.hypot(memo.x - player.x, memo.y - player.y);

    if (player.dashTimer > 0 && distance < RETURN_RANGE) {
      returnToSender(game, memo);
      showPopup(game, "RETURN TO SENDER");
      playSound(game, "combo");
    } else if (distance < MEMO_RADIUS + BODY_RADIUS) {
      memo.alive = false;
      hurtPlayer(game, memo.damage);
    }
  }

  game.memos = game.memos.filter((memo) => memo.alive);
};
