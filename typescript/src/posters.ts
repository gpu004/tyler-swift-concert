import { brickWall, dottedRule, fill, halftone, paperCard, stampMark, wrapText } from "./cards";
import type { Context } from "./cards";
import { VIEW_HEIGHT, VIEW_WIDTH } from "./config";
import { drawPoster, drawText } from "./font";
import { formatClock, minutesLeft, ratingFor } from "./game";
import { LEVELS } from "./levels";
import { AQUA, CREAM, GOLD, INK, NAVY, PAPER, PINK, PLUM, RED, SAND, TEAL } from "./palette";
import type { Game } from "./state";

export interface PosterArt {
  readonly flying: OffscreenCanvas;
  readonly boss: OffscreenCanvas;
}

const CONTROLS = [
  ["WASD", "Move. Mouse looks"],
  ["CLICK", "Staple: soften them"],
  ["SHIFT", "Dash: launch them"],
  ["R-CLICK", "Confetti: launch lots"],
  ["E", "Encore, when full"],
] as const;

const enterTicket = (context: Context, value: string, x: number, y: number, now: number): void => {
  const width = value.length * 6 + 26;
  const lift = Math.floor(now / 400) % 2;
  fill(context, INK, x - width / 2 - 1, y - 1 - lift, width + 4, 21);
  fill(context, RED, x - width / 2, y - lift, width, 18);
  drawPoster(context, value, x, y + 2 - lift, 1, PAPER, INK, "center");
};

const drawFlyers = (context: Context): void => {
  for (const [x, y, color] of [
    [398, 6, SAND],
    [6, 250, TEAL],
    [440, 230, GOLD],
  ] as const) {
    fill(context, INK, x - 1, y - 1, 38, 46);
    fill(context, color, x, y, 36, 44);
    fill(context, INK, x + 5, y + 7, 24, 3);
    fill(context, INK, x + 5, y + 14, 16, 3);
  }
};

const drawTitle = (context: Context, game: Game, art: PosterArt, now: number): void => {
  brickWall(context, VIEW_WIDTH, VIEW_HEIGHT);
  drawFlyers(context);
  paperCard(context, 14, 12, 296, 276);
  fill(context, GOLD, 17, 15, 290, 13);
  drawText(context, "SYNERGY CORP PRESENTS - ONE NIGHT ONLY", 162, 18, INK, "center");
  halftone(context, GOLD, 214, 168, 88);
  drawPoster(context, "ESCAPE", 24, 34, 5, RED, INK);
  drawPoster(context, "THE", 24, 114, 2, INK, SAND);
  drawPoster(context, "OFFICE", 24, 150, 3, INK, GOLD);
  context.drawImage(art.flying, 118, 17 + Math.round(Math.sin(now / 420) * 3));
  dottedRule(context, 20, 240, 284);
  drawText(context, "It's 6:30. The Taylor Swift concert is at 8:00.", 24, 247, INK);
  drawText(context, "Soften them up. Launch them. Win back time.", 24, 260, RED);
  drawText(context, "NO REFUNDS. NO QUICK SYNCS.", 24, 274, INK);
  drawText(context, "NO. 42", 303, 274, INK, "right");

  for (const [index, [keys, action]] of CONTROLS.entries()) {
    const x = 326 + (index % 2) * 5;
    const y = 58 + index * 31;
    paperCard(context, x, y, 138, 25, index % 2 === 0 ? CREAM : PAPER);
    drawText(context, keys, x + 5, y + 4, RED);
    drawText(context, action, x + 5, y + 14, INK);
  }

  enterTicket(context, "PRESS ENTER", 396, 226, now);

  if (game.bestScore > 0) {
    const best = `BEST ${game.bestScore.toLocaleString("en-US")}`;
    drawText(context, best, 396, 256, GOLD, "center");
  }

  const modes = [game.retro ? "1989 MODE" : "", game.party ? "PARTY MODE" : ""].join(" ").trim();
  drawText(context, modes, 396, 270, AQUA, "center");
};

const drawTally = (
  context: Context,
  rows: ReadonlyArray<readonly [string, string]>,
  x: number,
  y: number,
  width: number,
  shown: number,
): void => {
  for (const [index, [name, value]] of rows.entries()) {
    if (index >= shown) {
      return;
    }

    const top = y + index * 17;
    drawText(context, name, x, top + 3, INK);
    const box = value.length * 6 + 8;
    fill(context, INK, x + width - box, top, box, 13);
    drawText(context, value, x + width - 4, top + 3, PAPER, "right");
    dottedRule(context, x, top + 15, width);
  }
};

export const drawConcert = (context: Context, now: number): void => {
  const time = now / 1000;
  fill(context, PLUM, 0, 0, VIEW_WIDTH, VIEW_HEIGHT);

  for (let beam = 0; beam < 9; beam += 1) {
    const sway = Math.sin(time * 1.4 + beam) * 100;
    context.fillStyle = `hsl(${(beam * 47 + time * 60) % 360} 95% 65% / 0.32)`;
    context.beginPath();
    context.moveTo(40 + beam * 50, 0);
    context.lineTo(beam * 60 + sway - 34, 230);
    context.lineTo(beam * 60 + sway + 34, 230);
    context.fill();
  }

  fill(context, INK, 60, 196, 360, 40);

  for (let bulb = 0; bulb < 36; bulb += 1) {
    const color = (bulb + Math.floor(time * 6)) % 3 === 0 ? GOLD : PINK;
    fill(context, color, 62 + bulb * 10, 198, 5, 4);
  }

  for (let person = 0; person < 96; person += 1) {
    const row = person % 3;
    const x = Math.floor(person / 3) * 16 + row * 6 - 8;
    const y = 238 + row * 18 - Math.abs(Math.sin(time * 6.9 + person * 1.7)) * 9;
    const wave = Math.sin(time * 3.4 + person) * 4;
    context.fillStyle = row === 0 ? NAVY : INK;
    context.beginPath();
    context.arc(x + 7, y, 6, 0, Math.PI * 2);
    context.fill();
    context.fillRect(x, y + 5, 14, 70);
    context.fillRect(x + 12 + wave / 2, y - 16, 3, 24);
    fill(
      context,
      [PINK, AQUA, GOLD, PAPER][(person + Math.floor(time * 3)) % 4] ?? PINK,
      x + 11 + wave,
      y - 19,
      5,
      4,
    );
  }

  for (let piece = 0; piece < 110; piece += 1) {
    const x = (piece * 67 + Math.sin(time * 2 + piece) * 15) % VIEW_WIDTH;
    const y = (piece * 43 + time * (30 + (piece % 7) * 11)) % VIEW_HEIGHT;
    fill(context, [PINK, AQUA, GOLD, PAPER, RED][piece % 5] ?? PINK, x, y, 3, 2 + (piece % 3));
  }
};

const drawWin = (context: Context, game: Game, now: number, since: number): void => {
  const spare = Math.max(0, minutesLeft(game));
  const seats = game.vinyls >= LEVELS.length ? "ON STAGE" : ratingFor(spare).toUpperCase();
  drawConcert(context, now);
  paperCard(context, 90, 14, 300, 214);
  fill(context, GOLD, 93, 17, 294, 13);
  drawText(context, "OFFICIAL SCORECARD - TONIGHT'S SHOW", 240, 20, INK, "center");
  drawPoster(context, "YOU MADE IT!", 240, 35, 3, RED, INK, "center");

  drawTally(
    context,
    [
      ["Arrived", formatClock(game.minutes)],
      ["Minutes to spare", `${Math.floor(spare)}`],
      ["Launches / knockouts", `${game.launches} / ${game.kills}`],
      ["Longest bowl", `X${game.longestBowl}`],
      ["Best combo", `X${game.bestCombo}`],
      ["Vinyls", `${game.vinyls} / ${LEVELS.length}`],
      [
        game.score >= game.bestScore ? "Score - new best!" : "Score",
        game.score.toLocaleString("en-US"),
      ],
    ],
    104,
    86,
    272,
    Math.floor(since / 0.12),
  );

  if (since > 1) {
    const slam = Math.max(0, 1.12 - since) * 8;
    stampMark(context, seats, 388, 50, 2 + Math.round(slam), -0.2);
  }

  enterTicket(context, "ENTER: CLOCK IN AGAIN", 240, 208, now);
};

const LOSS_TIPS = [
  "One staple softens an intern. Then dash.",
  "Launch the first one into the rest of the queue.",
  "Glass breaks if you throw somebody at it.",
  "Dash through memos to return them to sender.",
  "Printers explode. Launch somebody into one.",
  "Encore makes you untouchable. Press E.",
  "Some whiteboards have a lucky number on them.",
] as const;

const drawLose = (
  context: Context,
  game: Game,
  art: PosterArt,
  now: number,
  since: number,
): void => {
  const drop = Math.max(0, 0.1 - since) * 200;
  brickWall(context, VIEW_WIDTH, VIEW_HEIGHT);
  drawFlyers(context);
  paperCard(context, 14, 12 - drop, 236, 276);
  fill(context, RED, 17, 15 - drop, 230, 13);
  drawText(context, "TONIGHT'S SHOW", 132, 18 - drop, PAPER, "center");
  halftone(context, RED, 134, 168 - drop, 84);
  context.drawImage(art.boss, 30, 50 - drop);
  drawPoster(context, "NOT", 24, 34 - drop, 4, INK, SAND);
  drawPoster(context, "TONIGHT", 24, 226 - drop, 4, RED, INK);

  if (since > 0.12) {
    stampMark(context, "SOLD OUT", 150, 150, 3, -0.22);
  }

  paperCard(context, 264, 30, 202, 212);
  drawPoster(context, "THE DAMAGE", 365, 38, 2, RED, INK, "center");

  for (const [index, line] of wrapText(game.lossReason, 30).entries()) {
    drawText(context, line, 365, 72 + index * 10, INK, "center");
  }

  drawTally(
    context,
    [
      ["Floor", `${game.levelIndex + 1} / ${LEVELS.length}`],
      ["Clock", formatClock(game.minutes)],
      ["Launches / KOs", `${game.launches} / ${game.kills}`],
      ["Longest bowl", `X${game.longestBowl}`],
      ["Score", game.score.toLocaleString("en-US")],
    ],
    274,
    90,
    182,
    5,
  );

  const tip = LOSS_TIPS[(game.kills + game.retries) % LOSS_TIPS.length] ?? "";

  for (const [index, line] of wrapText(tip, 28).entries()) {
    drawText(context, line, 365, 182 + index * 10, TEAL, "center");
  }

  enterTicket(context, "ENTER: TRY AGAIN", 365, 212, now);
};

const drawPaused = (context: Context): void => {
  paperCard(context, 130, 90, 220, 104);
  drawPoster(context, "PAUSED", 240, 100, 4, RED, INK, "center");
  drawText(context, "The clock is not running. Hydrate.", 240, 164, INK, "center");
  drawText(context, "Enter to resume, then click", 240, 178, INK, "center");
};

export const drawScreen = (
  context: Context,
  game: Game,
  art: PosterArt,
  now: number,
  since: number,
): void => {
  switch (game.screen) {
    case "title":
      drawTitle(context, game, art, now);
      break;
    case "won":
      drawWin(context, game, now, since);
      break;
    case "lost":
      drawLose(context, game, art, now, since);
      break;
    case "paused":
      drawPaused(context);
      break;
    case "playing":
      break;
  }
};
