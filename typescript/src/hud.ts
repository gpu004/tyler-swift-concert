import { cameraFor, spotFor } from "./camera";
import type { Camera } from "./camera";
import { dottedRule, fill, paperCard, tag, TONE_INKS, wrapText } from "./cards";
import type { Context } from "./cards";
import {
  BANNER_SECONDS,
  CEO_PHASE_HEALTH,
  CLOCK_WARNING_MINUTES,
  COMBO_SECONDS,
  DASH_COOLDOWN,
  ENCORE_FULL,
  LABEL_SECONDS,
  LEVEL_SIZE,
  PHONE_SECONDS,
  PLAYER_MAX_HEALTH,
  VIEW_HEIGHT,
  VIEW_WIDTH,
} from "./config";
import { drawPoster, drawText, posterHeight, posterWidth, textWidth } from "./font";
import { formatClock, minutesLeft, objectiveOf } from "./game";
import type { Tile } from "./levels";
import {
  AQUA,
  CREAM,
  DUSK,
  GOLD,
  GREEN,
  INK,
  MIST,
  NAVY,
  PAPER,
  PEACH,
  PINK,
  RED,
  SAND,
  TEAL,
  UMBER,
} from "./palette";
import { encoreFraction, ENEMY_STATS, inLaunchRange, isWindingUp } from "./state";
import type { Banner, Enemy, Game } from "./state";
import { buildFlowField, flowDirection, hasLineOfSight } from "./world";

const MIDDLE_X = VIEW_WIDTH / 2;
const MIDDLE_Y = VIEW_HEIGHT / 2;
const MARGIN = 7;

const drawFace = (context: Context, game: Game, x: number, y: number): void => {
  const health = game.player.health / PLAYER_MAX_HEALTH;
  const look = Math.round(Math.sin(game.time * 1.4));
  const hurt = game.damageFlash > 0;
  fill(context, INK, x, y, 30, 30);
  fill(context, hurt ? RED : TEAL, x + 1, y + 1, 28, 28);
  fill(context, INK, x + 5, y + 4, 20, 22);
  fill(context, PEACH, x + 6, y + 8, 18, 17);
  fill(context, UMBER, x + 5, y + 4, 20, 6);
  fill(context, UMBER, x + 5, y + 8, 3, 9);
  fill(context, UMBER, x + 22, y + 8, 3, 9);
  fill(context, INK, x + 10 + look, y + 13, 2, hurt ? 1 : 3);
  fill(context, INK, x + 18 + look, y + 13, 2, hurt ? 1 : 3);

  if (hurt || health <= 0.3) {
    fill(context, INK, x + 12, y + 19, 6, 4);
  } else if (health > 0.6) {
    fill(context, INK, x + 11, y + 20, 8, 2);
    fill(context, INK, x + 10, y + 19, 1, 1);
    fill(context, INK, x + 19, y + 19, 1, 1);
  } else {
    fill(context, INK, x + 12, y + 20, 7, 1);
  }

  if (health <= 0.6) {
    fill(context, RED, x + 8, y + 17, 3, 1);
  }
};

const HEALTH_CELLS = 14;

const drawVitals = (context: Context, game: Game): void => {
  const { player } = game;
  const x = MARGIN;
  const y = VIEW_HEIGHT - 47;
  const low = player.health <= 30;
  const jolt = game.damageFlash > 0 ? Math.round(Math.sin(game.time * 90) * 3) : 0;
  paperCard(context, x + jolt, y, 136, 40);
  drawFace(context, game, x + 5 + jolt, y + 5);
  const cells = Math.ceil((player.health / PLAYER_MAX_HEALTH) * HEALTH_CELLS);

  for (let cell = 0; cell < HEALTH_CELLS; cell += 1) {
    const filled = cell < cells;
    const color = filled ? (low ? RED : cell < 4 ? GOLD : GREEN) : SAND;
    fill(context, INK, x + 40 + cell * 5 + jolt, y + 5, 5, 11);
    fill(context, color, x + 41 + cell * 5 + jolt, y + 6, 3, 9);
  }

  drawText(context, `${Math.ceil(player.health)}`, x + 131 + jolt, y + 7, low ? RED : INK, "right");
  dottedRule(context, x + 40, y + 20, 91);
  fill(context, RED, x + 40, y + 27, 9, 4);
  fill(context, INK, x + 40, y + 31, 11, 2);
  const empty = player.staples <= 0;
  drawText(context, empty ? "KEYS" : `${player.staples}`, x + 55, y + 26, empty ? RED : INK);
  fill(context, PINK, x + 88, y + 25, 3, 3);
  fill(context, GOLD, x + 93, y + 24, 3, 3);
  fill(context, TEAL, x + 89, y + 30, 8, 4);
  drawText(context, `${player.confetti}`, x + 102, y + 26, player.confetti > 0 ? INK : RED);
};

const RAINBOW = [PINK, GOLD, AQUA, GREEN] as const;

const drawScore = (context: Context, game: Game): void => {
  const x = VIEW_WIDTH - 123;
  const y = VIEW_HEIGHT - 47;
  const ready = game.encoreMeter >= ENCORE_FULL || game.encoreTimer > 0;
  const beat = Math.floor(game.time * 8);
  paperCard(context, x, y, 116, 40);
  drawPoster(
    context,
    game.score.toLocaleString("en-US"),
    x + 110,
    y + 4,
    1,
    RED,
    "rgba(0,0,0,0)",
    "right",
  );
  dottedRule(context, x + 5, y + 21, 106);
  fill(context, INK, x + 5, y + 25, 106, 11);
  const width = Math.floor(104 * encoreFraction(game));

  for (let stripe = 0; stripe < width; stripe += 8) {
    const color = ready ? (RAINBOW[(stripe / 8 + beat) % 4] ?? PINK) : PINK;
    fill(context, color, x + 6 + stripe, y + 26, Math.min(8, width - stripe), 9);
  }

  const label = game.encoreMeter >= ENCORE_FULL ? "E: ENCORE!" : "ENCORE";
  drawText(context, label, x + 59, y + 28, INK, "center");
  drawText(context, label, x + 58, y + 27, PAPER, "center");
};

const drawClockCard = (context: Context, game: Game): void => {
  const warning = minutesLeft(game) < CLOCK_WARNING_MINUTES;
  const blink = warning && Math.floor(game.time * 4) % 2 === 0;
  paperCard(context, MIDDLE_X - 46, MARGIN, 92, 22, blink ? RED : CREAM);
  drawPoster(
    context,
    formatClock(game.minutes),
    MIDDLE_X,
    MARGIN + 4,
    1,
    blink ? PAPER : warning ? RED : INK,
    "rgba(0,0,0,0)",
    "center",
  );
};

const drawObjective = (context: Context, game: Game): void => {
  const { player } = game;
  const objective = objectiveOf(game);
  const near = Math.hypot(objective.target.x - player.x, objective.target.y - player.y) < 1.5;

  const [dirX, dirY] = near
    ? [objective.target.x - player.x, objective.target.y - player.y]
    : flowDirection(buildFlowField(game, objective.target, true), player);

  const width = textWidth(objective.text) + 22;
  const left = MIDDLE_X - width / 2;
  fill(context, INK, left, 33, width, 13);
  drawText(context, objective.text, left + 17, 36, PAPER);
  context.save();
  context.translate(Math.round(left + 8), 39);
  context.rotate(Math.atan2(dirY, dirX) - player.angle);
  context.fillStyle = GOLD;
  context.beginPath();
  context.moveTo(0, -5);
  context.lineTo(5, 4);
  context.lineTo(0, 2);
  context.lineTo(-5, 4);
  context.fill();
  context.restore();
};

const MAP_CELL = 3;
const MAP_SIZE = LEVEL_SIZE * MAP_CELL;
const MAP_X = VIEW_WIDTH - MAP_SIZE - MARGIN - 2;
const MAP_Y = MARGIN + 2;

const mapInk = (tile: Tile): string | null => {
  switch (tile) {
    case "door":
      return GOLD;
    case "exit":
      return GREEN;
    case "glass":
      return TEAL;
    case "floor":
      return null;
    default:
      return DUSK;
  }
};

const drawMinimap = (context: Context, game: Game): void => {
  const dot = (x: number, y: number, size: number, color: string): void => {
    fill(
      context,
      color,
      MAP_X + x * MAP_CELL - size / 2,
      MAP_Y + y * MAP_CELL - size / 2,
      size,
      size,
    );
  };

  paperCard(context, MAP_X - 2, MAP_Y - 2, MAP_SIZE + 4, MAP_SIZE + 4);

  for (const [y, row] of game.level.tiles.entries()) {
    for (const [x, tile] of row.entries()) {
      const ink = game.smashed.has(y * LEVEL_SIZE + x) ? null : mapInk(tile);

      if (ink !== null) {
        fill(context, ink, MAP_X + x * MAP_CELL, MAP_Y + y * MAP_CELL, MAP_CELL, MAP_CELL);
      }
    }
  }

  for (const enemy of game.enemies) {
    if (enemy.awake && !enemy.dead) {
      dot(enemy.x, enemy.y, enemy.kind === "ceo" ? 5 : 3, RED);
    }
  }

  const { target } = objectiveOf(game);
  const pulse = Math.floor(game.time * 5) % 2 === 0 ? 5 : 7;
  dot(target.x, target.y, pulse, INK);
  dot(target.x, target.y, pulse - 2, GOLD);
  const { player } = game;
  dot(player.x + Math.cos(player.angle), player.y + Math.sin(player.angle), 2, INK);
  dot(player.x, player.y, 5, INK);
  dot(player.x, player.y, 3, PINK);
};

const drawCombo = (context: Context, game: Game): void => {
  if (game.combo < 2) {
    return;
  }

  const fresh = game.comboTimer > COMBO_SECONDS - 0.12;
  const value = `X${game.combo}`;
  const scale = fresh ? 4 : 3;
  drawPoster(
    context,
    value,
    MARGIN + 3,
    65 - posterHeight(scale),
    scale,
    game.combo >= 8 ? PINK : GOLD,
    INK,
  );
  fill(context, INK, MARGIN + 2, 70, 72, 6);
  fill(context, RED, MARGIN + 3, 71, (70 * game.comboTimer) / COMBO_SECONDS, 4);
  drawText(context, "COMBO", posterWidth(value, scale) + 17, 55, INK);
  drawText(context, "COMBO", posterWidth(value, scale) + 16, 54, PAPER);
};

const drawBossBar = (context: Context, game: Game): void => {
  const boss = game.enemies.find((enemy) => enemy.kind === "ceo" && enemy.awake && !enemy.dead);

  if (boss === undefined) {
    return;
  }

  const width = 210;
  const left = MIDDLE_X - width / 2;
  const phase = ["Performance review", "All-hands", "Hostile takeover"][game.ceo.phase - 1] ?? "";
  paperCard(context, left - 4, 52, width + 8, 24);
  drawText(context, "THE CEO", left, 55, INK);
  drawText(context, phase, left + width, 55, RED, "right");
  fill(context, INK, left, 64, width, 9);
  fill(
    context,
    game.ceo.shield > 0 ? GOLD : RED,
    left + 1,
    65,
    ((width - 2) * boss.health) / ENEMY_STATS.ceo.health,
    7,
  );

  for (let mark = 1; mark < 3; mark += 1) {
    const at = (width * mark * CEO_PHASE_HEALTH) / ENEMY_STATS.ceo.health;
    fill(context, PAPER, left + at, 64, 2, 9);
  }
};

const drawPopups = (context: Context, game: Game): void => {
  for (const [index, popup] of game.popups.entries()) {
    if (popup.life < 0.25 && Math.floor(popup.life * 24) % 2 === 0) {
      continue;
    }

    const x = MIDDLE_X + 62;
    const y = MIDDLE_Y - 14 - index * 12 - (1 - popup.life) * 12;
    drawText(context, popup.text, x + 1, y + 1, INK);
    drawText(context, popup.text, x, y, index === 0 ? GOLD : PAPER);
  }
};

const drawBubble = (context: Context, words: string, x: number, y: number): void => {
  const width = textWidth(words) + 9;
  const left = Math.min(VIEW_WIDTH - width - 3, Math.max(3, x - width / 2));
  fill(context, INK, left - 1, y - 1, width + 2, 14);
  fill(context, PAPER, left, y, width, 12);
  drawText(context, words, left + 5, y + 3, INK);
  fill(context, INK, x - 3, y + 13, 7, 2);
  fill(context, PAPER, x - 2, y + 12, 5, 2);
  fill(context, INK, x - 1, y + 14, 3, 3);
};

const TAG_RANGE = 13;

const drawOverhead = (context: Context, game: Game, camera: Camera, enemy: Enemy): void => {
  const spot = spotFor(camera, enemy);

  if (enemy.dead || !enemy.awake || spot === null || spot.depth > TAG_RANGE) {
    return;
  }

  const x = Math.round(spot.x);

  if (x < 0 || x > VIEW_WIDTH || !hasLineOfSight(game, game.player, enemy)) {
    return;
  }

  const size = enemy.kind === "ceo" ? 1 : 0.88;
  const top = Math.max(66, Math.round(camera.horizon + spot.scale * (0.5 - size)) - 16);
  const charging = enemy.kind === "ceo" && game.ceo.chargeWindup > 0;

  if (isWindingUp(enemy) || charging) {
    tag(context, "!", x, top, RED);
  } else if (inLaunchRange(enemy)) {
    tag(context, "LAUNCH", x, top, Math.floor(game.time * 9) % 2 === 0 ? RED : GOLD);
  } else if (enemy.barkTimer > 0) {
    drawBubble(context, enemy.bark, x, top - 2);
  }
};

const drawLabels = (context: Context, game: Game, camera: Camera): void => {
  for (const enemy of game.enemies) {
    drawOverhead(context, game, camera, enemy);
  }

  for (const label of game.labels) {
    const spot = spotFor(camera, label);

    if (spot === null || !hasLineOfSight(game, game.player, label)) {
      continue;
    }

    const rise = (1 - label.life / LABEL_SECONDS) * 24;
    const y = Math.max(60, camera.horizon - spot.scale * 0.2 - rise);
    tag(context, label.text, Math.round(spot.x), Math.round(y), TONE_INKS[label.tone]);
  }
};

const drawBanner = (context: Context, banner: Banner): void => {
  const width = Math.max(posterWidth(banner.title, 3) + 30, textWidth(banner.subtitle) + 24);
  const age = BANNER_SECONDS - banner.life;
  const open = Math.min(1, age / 0.09);
  const shut = Math.min(1, banner.life / 0.14);
  const left = MIDDLE_X - width / 2;
  const top = 80;
  const slam = age < 0.09 ? 6 : 0;
  context.save();
  context.beginPath();
  context.rect(left - 4 + (1 - shut) * width, top - 6, (width + 10) * open * shut, 76);
  context.clip();
  paperCard(context, left, top - slam, width, 64);
  fill(context, TONE_INKS[banner.tone], left + 3, top + 3 - slam, width - 6, 3);
  drawPoster(
    context,
    banner.title,
    MIDDLE_X,
    top + 9 - slam,
    3,
    TONE_INKS[banner.tone],
    INK,
    "center",
  );
  drawText(context, banner.subtitle, MIDDLE_X, top + 55 - slam, INK, "center");
  context.restore();
};

const drawPhone = (context: Context, game: Game): void => {
  if (game.phone === null) {
    return;
  }

  const lines = wrapText(game.phone.text, 17);
  const age = PHONE_SECONDS - game.phone.life;
  const slide = Math.max(0, 1 - age / 0.18, 1 - game.phone.life / 0.18);
  const buzz = age < 0.5 ? Math.round(Math.sin(age * 90)) : 0;
  const width = 118;
  const height = 19 + lines.length * 10;
  const left = VIEW_WIDTH - width - MARGIN + slide * (width + 12) + buzz;
  const top = 90;
  fill(context, INK, left - 1, top - 1, width + 2, height + 2);
  fill(context, NAVY, left, top, width, height);
  fill(context, PINK, left + 5, top + 4, 8, 8);
  drawText(context, "MIA", left + 17, top + 5, PAPER);
  drawText(context, "NOW", left + width - 5, top + 5, MIST, "right");
  fill(context, TEAL, left + 4, top + 14, width - 8, height - 17);

  for (const [index, line] of lines.entries()) {
    drawText(context, line, left + 8, top + 17 + index * 10, PAPER);
  }
};

const drawCrosshair = (context: Context, game: Game): void => {
  for (const [x, y, width, height] of [
    [-8, 0, 5, 1],
    [4, 0, 5, 1],
    [0, -8, 1, 5],
    [0, 4, 1, 5],
  ] as const) {
    fill(context, INK, MIDDLE_X + x - 1, MIDDLE_Y + y - 1, width + 2, height + 2);
    fill(context, PAPER, MIDDLE_X + x, MIDDLE_Y + y, width, height);
  }

  const ready = 1 - game.player.dashCooldown / DASH_COOLDOWN;
  fill(context, INK, MIDDLE_X - 10, MIDDLE_Y + 14, 21, 4);
  fill(context, ready >= 1 ? AQUA : DUSK, MIDDLE_X - 9, MIDDLE_Y + 15, 19 * ready, 2);

  if (game.hitMarker > 0) {
    for (const side of [-1, 1]) {
      for (let step = 5; step < 11; step += 1) {
        fill(context, RED, MIDDLE_X + side * step, MIDDLE_Y + step, 2, 2);
        fill(context, RED, MIDDLE_X + side * step, MIDDLE_Y - step, 2, 2);
      }
    }
  }
};

const drawRush = (context: Context, game: Game): void => {
  if (game.player.dashTimer <= 0) {
    return;
  }

  context.strokeStyle = PAPER;
  context.lineWidth = 2;
  context.beginPath();

  for (let line = 0; line < 30; line += 1) {
    const angle = (line / 30) * Math.PI * 2 + game.time * 9;
    context.moveTo(MIDDLE_X + Math.cos(angle) * 150, MIDDLE_Y + Math.sin(angle) * 95);
    context.lineTo(MIDDLE_X + Math.cos(angle) * 320, MIDDLE_Y + Math.sin(angle) * 210);
  }

  context.stroke();
};

export const drawPlayHud = (context: Context, game: Game, locked: boolean): void => {
  const camera = cameraFor(game);
  drawRush(context, game);
  drawLabels(context, game, camera);
  drawCrosshair(context, game);
  drawPopups(context, game);
  drawVitals(context, game);
  drawScore(context, game);
  drawClockCard(context, game);
  drawObjective(context, game);
  drawCombo(context, game);
  drawMinimap(context, game);
  drawPhone(context, game);

  if (game.banner === null) {
    drawBossBar(context, game);
  } else {
    drawBanner(context, game.banner);
  }

  if (game.messageTimer > 0) {
    const width = textWidth(game.message) + 12;
    fill(context, INK, MIDDLE_X - width / 2, VIEW_HEIGHT - 66, width, 13);
    drawText(context, game.message, MIDDLE_X, VIEW_HEIGHT - 63, GOLD, "center");
  }

  if (!locked && game.screen === "playing") {
    drawText(context, "Click to capture the mouse", MIDDLE_X, VIEW_HEIGHT - 12, PAPER, "center");
  }
};
