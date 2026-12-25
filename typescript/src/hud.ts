import {
  CLOCK_WARNING_MINUTES,
  COMBO_SECONDS,
  DASH_COOLDOWN,
  ENCORE_FULL,
  LEVEL_SIZE,
  PLAYER_MAX_HEALTH,
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
  STATUS_BAR_TOP,
} from "./config";
import { formatClock, minutesLeft, objectiveOf, ratingFor } from "./game";
import { LEVELS } from "./levels";
import type { Tile } from "./levels";
import { encoreFraction, ENEMY_STATS } from "./state";
import type { Game } from "./state";
import { buildFlowField, flowDirection } from "./world";

type Context = CanvasRenderingContext2D;

const PINK = "#ff4fa3";
const GOLD = "#ffd54f";
const RED = "#e53935";
const PANEL = "#2a2430";
const BAR_HEIGHT = SCREEN_HEIGHT - STATUS_BAR_TOP;
const VIEW_CENTER_X = SCREEN_WIDTH / 2;
const VIEW_CENTER_Y = STATUS_BAR_TOP / 2;

const HEADING = "bold 22px monospace";
const SMALL = "bold 18px monospace";

const CONTROLS = [
  ["WASD + mouse", "move and look"],
  ["Left click / Space", "staple"],
  ["Right click / F", "confetti cannon"],
  ["Shift", "chair dash (rams and dodges)"],
  ["E", "Encore, when the meter is full"],
  ["Esc", "pause"],
] as const;

const text = (
  context: Context,
  value: string,
  x: number,
  y: number,
  font: string,
  color: string,
): void => {
  context.font = font;
  context.fillStyle = "#000";
  context.fillText(value, x + 2, y + 2);
  context.fillStyle = color;
  context.fillText(value, x, y);
};

const centered = (
  context: Context,
  value: string,
  y: number,
  font: string,
  color: string,
): void => {
  context.textAlign = "center";
  text(context, value, SCREEN_WIDTH / 2, y, font, color);
  context.textAlign = "left";
};

const drawStapler = (context: Context, game: Game): void => {
  const { player } = game;
  const bobX = Math.sin(player.walkPhase) * 10;
  const bobY = Math.abs(Math.cos(player.walkPhase)) * 8;
  const recoil = player.attackTimer > 0 ? 12 : 0;
  const x = VIEW_CENTER_X + 40 + bobX;
  const y = STATUS_BAR_TOP - 110 + bobY + recoil;
  context.save();
  context.translate(x, y);
  context.rotate(-0.12);
  context.fillStyle = "#3a3a3a";
  context.fillRect(-90, 70, 190, 40);
  context.fillStyle = "#c62828";
  context.beginPath();
  context.moveTo(-95, 70);
  context.lineTo(95, 40 + recoil * 0.8);
  context.lineTo(105, 58 + recoil * 0.8);
  context.lineTo(-95, 88);
  context.fill();
  context.fillStyle = "#8e0000";
  context.fillRect(-95, 84, 200, 8);
  context.fillStyle = "#cfd8dc";
  context.fillRect(70, 58, 30, 6);
  context.fillStyle = "#f1c27d";
  context.beginPath();
  context.ellipse(-20, 60 + recoil * 0.5, 55, 26, -0.2, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#e0ac69";
  context.fillRect(-70, 72, 60, 50);
  context.fillStyle = "#ff4fa3";
  context.fillRect(-72, 96, 64, 8);
  context.fillStyle = "#ffeb3b";
  context.fillRect(-60, 96, 8, 8);
  context.fillStyle = "#03a9f4";
  context.fillRect(-40, 96, 8, 8);
  context.restore();
};

const drawKeyboard = (context: Context, game: Game): void => {
  const { player } = game;
  const swing = player.attackTimer > 0 ? -60 : 0;
  const bob = Math.abs(Math.cos(player.walkPhase)) * 8;
  context.save();
  context.translate(VIEW_CENTER_X + 120, STATUS_BAR_TOP - 40 + bob);
  context.rotate(-0.5 + (swing * Math.PI) / 360);
  context.fillStyle = "#263238";
  context.fillRect(-160, -40, 240, 70);

  for (let row = 0; row < 4; row += 1) {
    for (let key = 0; key < 14; key += 1) {
      context.fillStyle = (row + key) % 7 === 0 ? PINK : "#cfd8dc";
      context.fillRect(-152 + key * 16.5, -32 + row * 15, 13, 11);
    }
  }

  context.restore();
};

const drawCannon = (context: Context, game: Game): void => {
  const recoil = game.player.attackTimer * 220;
  context.save();
  context.translate(VIEW_CENTER_X, STATUS_BAR_TOP - 20 + recoil);
  context.fillStyle = "#7b1fa2";
  context.beginPath();
  context.moveTo(-28, 30);
  context.lineTo(-54, -120);
  context.lineTo(54, -120);
  context.lineTo(28, 30);
  context.fill();
  context.fillStyle = "#4a0f66";
  context.beginPath();
  context.ellipse(0, -120, 54, 16, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = GOLD;
  context.fillRect(-47, -86, 94, 12);
  context.fillRect(-39, -40, 78, 10);
  context.fillStyle = "#f1c27d";
  context.fillRect(-46, -20, 30, 50);
  context.fillRect(16, -20, 30, 50);
  context.restore();
};

const drawWeapon = (context: Context, game: Game): void => {
  const { player } = game;

  if (player.attackTimer > 0 && player.weapon === "confetti") {
    drawCannon(context, game);
  } else if (player.staples > 0 || game.encoreTimer > 0) {
    drawStapler(context, game);
  } else {
    drawKeyboard(context, game);
  }
};

const drawFace = (context: Context, game: Game, x: number, y: number, now: number): void => {
  const health = game.player.health / PLAYER_MAX_HEALTH;
  const look = Math.round(Math.sin(now / 700) * 3);
  context.fillStyle = "#1a141e";
  context.fillRect(x, y, 84, BAR_HEIGHT - 12);
  context.fillStyle = health > 0.3 ? "#f1c27d" : "#e5a46a";
  context.fillRect(x + 16, y + 14, 52, 58);
  context.fillStyle = "#8d5524";
  context.fillRect(x + 12, y + 6, 60, 14);
  context.fillRect(x + 12, y + 6, 8, 40);
  context.fillRect(x + 64, y + 6, 8, 40);
  context.fillStyle = "#fff";
  context.fillRect(x + 26 + look, y + 32, 10, 8);
  context.fillRect(x + 48 + look, y + 32, 10, 8);
  context.fillStyle = "#222";
  context.fillRect(x + 29 + look, y + 34, 5, 5);
  context.fillRect(x + 51 + look, y + 34, 5, 5);

  if (game.damageFlash > 0 || health <= 0.3) {
    context.fillStyle = "#7b1f1f";
    context.fillRect(x + 32, y + 56, 20, 8);
  } else if (health > 0.6) {
    context.fillStyle = "#7b1f1f";
    context.fillRect(x + 30, y + 56, 24, 4);
    context.fillRect(x + 28, y + 53, 4, 4);
    context.fillRect(x + 52, y + 53, 4, 4);
  } else {
    context.fillStyle = "#7b1f1f";
    context.fillRect(x + 30, y + 57, 24, 3);
  }

  if (health <= 0.6) {
    context.fillStyle = "#c62828";
    context.fillRect(x + 20, y + 44, 6, 3);
  }

  if (health <= 0.3) {
    context.fillStyle = "#4fc3f7";
    context.fillRect(x + 62, y + 24, 4, 8);
  }
};

const panel = (
  context: Context,
  label: string,
  value: string,
  x: number,
  width: number,
  color: string,
): void => {
  context.fillStyle = PANEL;
  context.fillRect(x, STATUS_BAR_TOP + 6, width, BAR_HEIGHT - 12);
  context.strokeStyle = "#4a3f52";
  context.lineWidth = 2;
  context.strokeRect(x, STATUS_BAR_TOP + 6, width, BAR_HEIGHT - 12);
  context.textAlign = "center";
  text(context, value, x + width / 2, STATUS_BAR_TOP + 52, "bold 34px monospace", color);
  text(context, label, x + width / 2, STATUS_BAR_TOP + 78, "bold 13px monospace", "#bdb3c7");
  context.textAlign = "left";
};

const drawEncoreBar = (context: Context, game: Game, now: number): void => {
  const width = 200;
  const x = SCREEN_WIDTH - width - 8;
  const y = STATUS_BAR_TOP + 66;
  const ready = game.encoreMeter >= ENCORE_FULL || game.encoreTimer > 0;
  context.fillStyle = "#1a141e";
  context.fillRect(x, y, width, 24);
  context.fillStyle = ready ? `hsl(${(now / 4) % 360} 90% 62%)` : PINK;
  context.fillRect(x, y, width * encoreFraction(game), 24);
  context.textAlign = "center";
  text(
    context,
    game.encoreMeter >= ENCORE_FULL ? "PRESS E: ENCORE!" : "ENCORE",
    x + width / 2,
    y + 17,
    "bold 14px monospace",
    "#fff",
  );
  context.textAlign = "left";
};

const drawStatusBar = (context: Context, game: Game, now: number): void => {
  const { player } = game;
  const warning = minutesLeft(game) < CLOCK_WARNING_MINUTES;
  const blink = warning && Math.floor(now / 250) % 2 === 0;
  const gradient = context.createLinearGradient(0, STATUS_BAR_TOP, 0, SCREEN_HEIGHT);
  gradient.addColorStop(0, "#3d3346");
  gradient.addColorStop(1, "#1e1824");
  context.fillStyle = gradient;
  context.fillRect(0, STATUS_BAR_TOP, SCREEN_WIDTH, BAR_HEIGHT);
  context.fillStyle = PINK;
  context.fillRect(0, STATUS_BAR_TOP, SCREEN_WIDTH, 3);
  panel(context, "HEALTH", `${Math.ceil(player.health)}%`, 8, 140, player.health > 30 ? GOLD : RED);
  panel(context, player.staples > 0 ? "STAPLES" : "KEYBOARD", `${player.staples}`, 156, 120, GOLD);
  panel(context, "CONFETTI", `${player.confetti}`, 284, 120, player.confetti > 0 ? PINK : RED);
  drawFace(context, game, 412, STATUS_BAR_TOP + 6, now);
  panel(
    context,
    `CLOCK  FLOOR ${game.levelIndex + 1}/${LEVELS.length}`,
    formatClock(game.minutes),
    504,
    240,
    warning ? (blink ? "#fff" : RED) : "#7cf29c",
  );
  context.textAlign = "right";
  text(
    context,
    game.score.toLocaleString("en-US"),
    SCREEN_WIDTH - 10,
    STATUS_BAR_TOP + 46,
    "bold 34px monospace",
    "#9ad0ff",
  );
  context.textAlign = "left";
  drawEncoreBar(context, game, now);
};

const MINIMAP_CELL = 5;
const MINIMAP_X = SCREEN_WIDTH - LEVEL_SIZE * MINIMAP_CELL - 12;
const MINIMAP_Y = 12;

const minimapColor = (tile: Tile): string => {
  switch (tile) {
    case "floor":
      return "rgba(20,14,28,0.55)";
    case "door":
      return "#c98a4b";
    case "exit":
      return "#7cf29c";
    default:
      return "rgba(214,204,224,0.65)";
  }
};

const drawMinimap = (context: Context, game: Game, now: number): void => {
  const dot = (x: number, y: number, size: number, color: string): void => {
    context.fillStyle = color;
    context.fillRect(
      MINIMAP_X + x * MINIMAP_CELL - size / 2,
      MINIMAP_Y + y * MINIMAP_CELL - size / 2,
      size,
      size,
    );
  };

  for (const [y, row] of game.level.tiles.entries()) {
    for (const [x, tile] of row.entries()) {
      dot(x + 0.5, y + 0.5, MINIMAP_CELL, minimapColor(tile));
    }
  }

  for (const enemy of game.enemies) {
    if (enemy.awake && !enemy.dead) {
      dot(enemy.x, enemy.y, enemy.kind === "ceo" ? 8 : 4, "#ff5a5a");
    }
  }

  const { target } = objectiveOf(game);
  dot(target.x, target.y, 6 + Math.sin(now / 150) * 3, GOLD);
  const { player } = game;
  context.save();
  context.translate(MINIMAP_X + player.x * MINIMAP_CELL, MINIMAP_Y + player.y * MINIMAP_CELL);
  context.rotate(player.angle);
  context.fillStyle = "#7cf2ff";
  context.beginPath();
  context.moveTo(7, 0);
  context.lineTo(-5, 5);
  context.lineTo(-5, -5);
  context.fill();
  context.restore();
};

const drawObjective = (context: Context, game: Game): void => {
  const { player } = game;
  const objective = objectiveOf(game);
  const near = Math.hypot(objective.target.x - player.x, objective.target.y - player.y) < 1.5;

  const [dirX, dirY] = near
    ? [objective.target.x - player.x, objective.target.y - player.y]
    : flowDirection(buildFlowField(game, objective.target, true), player);

  centered(context, objective.text, 62, "bold 18px monospace", "#fff");
  context.save();
  context.translate(VIEW_CENTER_X, 26);
  context.rotate(Math.atan2(dirY, dirX) - player.angle);
  context.fillStyle = GOLD;
  context.strokeStyle = "#000";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(0, -18);
  context.lineTo(14, 12);
  context.lineTo(0, 5);
  context.lineTo(-14, 12);
  context.closePath();
  context.fill();
  context.stroke();
  context.restore();
};

const drawCombo = (context: Context, game: Game): void => {
  if (game.combo < 2) {
    return;
  }

  const pop = Math.max(0, game.comboTimer - COMBO_SECONDS + 0.2) * 90;
  text(context, `x${game.combo}`, 18, 58, `bold ${Math.round(48 + pop)}px monospace`, PINK);
  text(context, "COMBO", 20, 78, "bold 16px monospace", "#fff");
  context.fillStyle = GOLD;
  context.fillRect(20, 86, (110 * game.comboTimer) / COMBO_SECONDS, 6);
};

const drawBossBar = (context: Context, game: Game): void => {
  const ceo = game.enemies.find((enemy) => enemy.kind === "ceo" && enemy.awake && !enemy.dead);

  if (ceo === undefined) {
    return;
  }

  context.fillStyle = "#1a141ecc";
  context.fillRect(240, 116, 480, 22);
  context.fillStyle = game.allHands ? RED : "#b388ff";
  context.fillRect(243, 119, (474 * ceo.health) / ENEMY_STATS.ceo.health, 16);
  centered(context, "THE CEO", 133, "bold 15px monospace", "#fff");
};

const drawPopups = (context: Context, game: Game): void => {
  for (const [index, popup] of game.popups.entries()) {
    context.globalAlpha = Math.min(1, popup.life * 2);
    text(
      context,
      popup.text,
      VIEW_CENTER_X + 40,
      VIEW_CENTER_Y - 20 - index * 26 - (1 - popup.life) * 24,
      "bold 22px monospace",
      index === 0 ? GOLD : "#fff",
    );
    context.globalAlpha = 1;
  }
};

const drawOverlayFlashes = (context: Context, game: Game): void => {
  if (game.damageFlash > 0) {
    context.fillStyle = `rgba(229,57,53,${(game.damageFlash * 0.9).toFixed(3)})`;
    context.fillRect(0, 0, SCREEN_WIDTH, STATUS_BAR_TOP);
  }

  if (game.pickupFlash > 0) {
    context.fillStyle = `rgba(255,213,79,${(game.pickupFlash * 0.6).toFixed(3)})`;
    context.fillRect(0, 0, SCREEN_WIDTH, STATUS_BAR_TOP);
  }

  if (game.player.dashTimer > 0) {
    context.strokeStyle = "rgba(255,255,255,0.55)";
    context.lineWidth = 3;
    context.beginPath();

    for (let line = 0; line < 28; line += 1) {
      const angle = (line / 28) * Math.PI * 2 + game.time * 9;
      context.moveTo(VIEW_CENTER_X + Math.cos(angle) * 260, VIEW_CENTER_Y + Math.sin(angle) * 150);
      context.lineTo(VIEW_CENTER_X + Math.cos(angle) * 620, VIEW_CENTER_Y + Math.sin(angle) * 380);
    }

    context.stroke();
  }
};

const drawCrosshair = (context: Context, game: Game): void => {
  context.fillStyle = "rgba(255,255,255,0.8)";
  context.fillRect(VIEW_CENTER_X - 12, VIEW_CENTER_Y - 1, 8, 2);
  context.fillRect(VIEW_CENTER_X + 4, VIEW_CENTER_Y - 1, 8, 2);
  context.fillRect(VIEW_CENTER_X - 1, VIEW_CENTER_Y - 12, 2, 8);
  context.fillRect(VIEW_CENTER_X - 1, VIEW_CENTER_Y + 4, 2, 8);
  const dash = 1 - game.player.dashCooldown / DASH_COOLDOWN;
  context.fillStyle = dash >= 1 ? "#7cf2ff" : "rgba(255,255,255,0.4)";
  context.fillRect(VIEW_CENTER_X - 16, VIEW_CENTER_Y + 22, 32 * dash, 3);

  if (game.hitMarker > 0) {
    context.strokeStyle = PINK;
    context.lineWidth = 4;
    context.beginPath();

    for (const [x, y] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const) {
      context.moveTo(VIEW_CENTER_X + x * 9, VIEW_CENTER_Y + y * 9);
      context.lineTo(VIEW_CENTER_X + x * 19, VIEW_CENTER_Y + y * 19);
    }

    context.stroke();
  }
};

export const drawPlayHud = (context: Context, game: Game, locked: boolean, now: number): void => {
  drawOverlayFlashes(context, game);
  drawWeapon(context, game);
  drawCrosshair(context, game);
  drawPopups(context, game);
  drawObjective(context, game);
  drawCombo(context, game);
  drawBossBar(context, game);
  drawMinimap(context, game, now);

  if (game.messageTimer > 0) {
    centered(context, game.message, 98, "bold 26px monospace", GOLD);
  }

  if (!locked && game.screen === "playing") {
    centered(
      context,
      "Click to capture the mouse",
      STATUS_BAR_TOP - 16,
      "bold 16px monospace",
      "#ffffffaa",
    );
  }

  drawStatusBar(context, game, now);
};

const backdrop = (context: Context, hue: string, now: number): void => {
  const gradient = context.createLinearGradient(0, 0, 0, SCREEN_HEIGHT);
  gradient.addColorStop(0, hue);
  gradient.addColorStop(1, "#0b0710");
  context.fillStyle = gradient;
  context.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
  const time = now / 1000;

  for (let beam = 0; beam < 5; beam += 1) {
    const sway = Math.sin(time * 0.7 + beam * 1.3) * 120;
    context.fillStyle = beam % 2 === 0 ? "rgba(255,79,163,0.10)" : "rgba(124,242,255,0.08)";
    context.beginPath();
    context.moveTo(120 + beam * 180, SCREEN_HEIGHT);
    context.lineTo(60 + beam * 180 + sway, 0);
    context.lineTo(180 + beam * 180 + sway, 0);
    context.fill();
  }

  for (let star = 0; star < 60; star += 1) {
    const twinkle = (Math.sin(time * 3 + star) + 1) / 2;
    context.fillStyle = `rgba(255,255,255,${(0.2 + twinkle * 0.6).toFixed(2)})`;
    context.fillRect((star * 157) % SCREEN_WIDTH, (star * 71) % 320, 2, 2);
  }
};

const drawSkyline = (context: Context): void => {
  context.fillStyle = "#140f1c";

  for (let building = 0; building < 16; building += 1) {
    const height = 80 + ((building * 53) % 130);
    context.fillRect(building * 62, SCREEN_HEIGHT - height, 56, height);
  }

  context.fillStyle = "#ffd54f55";

  for (let window = 0; window < 90; window += 1) {
    const x = (window * 37) % SCREEN_WIDTH;
    const y = SCREEN_HEIGHT - 20 - ((window * 29) % 150);
    context.fillRect(x, y, 6, 8);
  }
};

const drawTitle = (context: Context, game: Game, now: number): void => {
  backdrop(context, game.retro ? "#0f3a6b" : "#3a1047", now);
  drawSkyline(context);
  const bounce = Math.sin(now / 300) * 4;
  centered(context, "ESCAPE THE OFFICE", 130 + bounce, "bold 72px monospace", PINK);
  centered(context, "It's 6:30. The Taylor Swift concert is at 8:00.", 182, HEADING, "#fff");
  centered(context, "Every KO buys back time. So make some noise.", 212, HEADING, GOLD);

  for (const [index, [keys, action]] of CONTROLS.entries()) {
    context.textAlign = "right";
    text(context, keys, VIEW_CENTER_X - 14, 262 + index * 27, "bold 18px monospace", "#7cf2ff");
    context.textAlign = "left";
    text(context, action, VIEW_CENTER_X + 14, 262 + index * 27, "18px monospace", "#fff");
  }

  if (Math.floor(now / 500) % 2 === 0) {
    centered(context, "PRESS ENTER", 470, "bold 38px monospace", "#7cf29c");
  }

  const modes = [game.retro ? "1989 MODE" : "", game.party ? "PARTY MODE" : ""].join("  ").trim();
  centered(context, modes, 510, HEADING, GOLD);
};

const drawConcert = (context: Context, now: number): void => {
  const time = now / 1000;
  context.fillStyle = "#1a0b26";
  context.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);

  for (let beam = 0; beam < 9; beam += 1) {
    const sway = Math.sin(time * 1.4 + beam) * 200;
    context.fillStyle = `hsl(${(beam * 47 + time * 60) % 360} 95% 65% / 0.2)`;
    context.beginPath();
    context.moveTo(80 + beam * 100, 0);
    context.lineTo(beam * 120 + sway - 60, 440);
    context.lineTo(beam * 120 + sway + 60, 440);
    context.fill();
  }

  context.fillStyle = "#2c1440";
  context.fillRect(140, 400, 680, 60);

  for (let bulb = 0; bulb < 34; bulb += 1) {
    context.fillStyle = (bulb + Math.floor(time * 6)) % 3 === 0 ? GOLD : PINK;
    context.fillRect(144 + bulb * 20, 402, 10, 6);
  }

  for (let person = 0; person < 75; person += 1) {
    const row = person % 3;
    const x = Math.floor(person / 3) * 40 + row * 13;
    const y = 480 + row * 38 - Math.abs(Math.sin(time * 6.9 + person * 1.7)) * 16;
    context.fillStyle = ["#0d0614", "#130a1c", "#190e25"][row] ?? "#000";
    context.fillRect(x, y, 26, 140);
    context.beginPath();
    context.arc(x + 13, y - 6, 12, 0, Math.PI * 2);
    context.fill();
    const wave = Math.sin(time * 3.4 + person) * 8;
    context.fillRect(x + 22 + wave / 2, y - 34, 6, 40);
    context.fillStyle = `hsl(${(person * 53 + time * 120) % 360} 95% 65%)`;
    context.fillRect(x + 20 + wave, y - 38, 10, 6);
  }

  for (let piece = 0; piece < 130; piece += 1) {
    const x = (piece * 131 + Math.sin(time * 2 + piece) * 30) % SCREEN_WIDTH;
    const y = (piece * 89 + time * (60 + (piece % 7) * 22)) % SCREEN_HEIGHT;
    context.fillStyle = `hsl(${(piece * 67) % 360} 90% 66%)`;
    context.fillRect(x, y, 6, 4 + (piece % 4));
  }
};

const drawWin = (context: Context, game: Game, now: number): void => {
  const spare = Math.max(0, minutesLeft(game));
  const seats = game.vinyls >= LEVELS.length ? "On stage" : ratingFor(spare);
  const record = game.score >= game.bestScore ? "  NEW BEST!" : "";
  drawConcert(context, now);
  context.fillStyle = "rgba(13,6,20,0.62)";
  context.fillRect(150, 40, 660, 340);
  centered(context, "YOU MADE IT!", 112, "bold 72px monospace", PINK);
  centered(
    context,
    `${formatClock(game.minutes)}, ${Math.floor(spare)} minutes to spare`,
    154,
    HEADING,
    "#fff",
  );
  centered(context, `Your seats: ${seats}`, 206, "bold 38px monospace", GOLD);
  centered(
    context,
    `Score ${game.score.toLocaleString("en-US")}${record}`,
    252,
    "bold 28px monospace",
    "#9ad0ff",
  );
  centered(context, `Best ${game.bestScore.toLocaleString("en-US")}`, 280, SMALL, "#d6cce0");
  centered(
    context,
    `KOs ${game.kills}   Best combo x${game.bestCombo}   Vinyls ${game.vinyls}/${LEVELS.length}`,
    314,
    SMALL,
    "#d6cce0",
  );
  centered(context, "Press Enter to clock in again", 356, HEADING, "#7cf29c");
};

const LOSS_TIPS = [
  "Tip: dash through memos to return them to sender.",
  "Tip: printers explode. Interns hate that.",
  "Tip: a full Encore makes you untouchable. Press E.",
  "Tip: confetti at point-blank range ends most meetings.",
  "Tip: some whiteboards have a lucky number on them.",
];

const drawLose = (context: Context, game: Game, now: number): void => {
  backdrop(context, "#3b0d0d", now);
  centered(context, "NOT TONIGHT", 160, "bold 80px monospace", RED);
  centered(context, game.lossReason, 230, "bold 30px monospace", "#fff");
  centered(
    context,
    `${game.level.name}   KOs ${game.kills}   Score ${game.score.toLocaleString("en-US")}`,
    276,
    SMALL,
    "#d6cce0",
  );
  centered(context, LOSS_TIPS[game.kills % LOSS_TIPS.length] ?? "", 340, SMALL, GOLD);
  centered(context, "Press Enter to retry this floor", 420, "bold 28px monospace", "#7cf29c");
};

const drawPaused = (context: Context): void => {
  context.fillStyle = "rgba(10,6,16,0.7)";
  context.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
  centered(context, "PAUSED", 220, "bold 64px monospace", GOLD);
  centered(context, "The clock is not running. Hydrate.", 270, HEADING, "#fff");
  centered(
    context,
    "Press Enter to resume, then click to capture the mouse",
    310,
    SMALL,
    "#d6cce0",
  );
};

export const drawScreen = (context: Context, game: Game, now: number): void => {
  switch (game.screen) {
    case "title":
      drawTitle(context, game, now);
      break;
    case "won":
      drawWin(context, game, now);
      break;
    case "lost":
      drawLose(context, game, now);
      break;
    case "paused":
      drawPaused(context);
      break;
    case "playing":
      break;
  }
};
