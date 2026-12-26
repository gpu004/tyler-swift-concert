import {
  BACKSTAGE_MINUTES,
  BRACELET_MINUTES,
  CAT_HEALTH,
  CLOCK_START_MINUTES,
  COFFEE_HEALTH,
  CONCERT_START_MINUTES,
  CONFETTI_AMMO,
  DASH_BUFFER,
  DASH_COOLDOWN,
  DASH_DAMAGE,
  DASH_RANGE,
  DASH_SECONDS,
  DASH_SPEED,
  DOOR_CLOSE_RANGE,
  DOOR_OPEN_SECONDS,
  DOOR_RANGE,
  ENCORE_FULL,
  ENCORE_SECONDS,
  ENCORE_SPEED,
  ELEVATOR_SECONDS,
  ELEVATOR_WAVE_SECONDS,
  EXIT_RANGE,
  FLOOR_CLEAR_HEALTH,
  FLOOR_SEATS_MINUTES,
  FRONT_ROW_MINUTES,
  GRACE_SECONDS,
  GAME_MINUTES_PER_SECOND,
  IDLE_SECONDS,
  LEVEL_SIZE,
  PHONE_WARNINGS,
  PICKUP_RANGE,
  PLAYER_MAX_CONFETTI,
  PLAYER_MAX_HEALTH,
  PLAYER_MAX_STAPLES,
  PLAYER_SPEED,
  PLAYER_START_CONFETTI,
  PLAYER_START_STAPLES,
  PLAYER_TURN_SPEED,
  RETRY_HEALTH_STEP,
  RETRY_LATEST_MINUTES,
  RETRY_MAX_HEALTH,
  RETRY_MINUTES_STEP,
  SPARE_MINUTE_POINTS,
  STAPLES_AMMO,
  VINYL_POINTS,
} from "./config";
import {
  awardBonus,
  damageEnemy,
  fireConfetti,
  firePrimary,
  revealSecretsNear,
  rewindClock,
  say,
} from "./combat";
import { replyAll, updateEnemies, updateMemos } from "./enemies";
import { LEVELS } from "./levels";
import type { Level, Point } from "./levels";
import {
  burst,
  createCeo,
  createEnemy,
  playSound,
  shake,
  showBanner,
  showLabel,
  showMessage,
  textFromMia,
} from "./state";
import type { Cheat, Game, Input, Pickup, Player } from "./state";
import { hasLineOfSight, moveBody, tileAt, tileKey } from "./world";

export type Rating = "Backstage" | "Front row" | "Floor seats" | "Nosebleeds";

const levelAt = (index: number): Level => {
  const level = LEVELS[index];

  if (level === undefined) {
    throw new Error(`No level ${index}`);
  }

  return level;
};

const freshPlayer = (level: Level): Player => ({
  x: level.playerX,
  y: level.playerY,
  angle: 0,
  health: PLAYER_MAX_HEALTH,
  staples: PLAYER_START_STAPLES,
  confetti: PLAYER_START_CONFETTI,
  hasKeycard: false,
  cooldown: 0,
  confettiCooldown: 0,
  attackTimer: 0,
  weapon: "stapler",
  walkPhase: 0,
  mercyTimer: 0,
  dashTimer: 0,
  dashCooldown: 0,
  dashBuffer: 0,
  dashX: 0,
  dashY: 0,
});

export const loadLevel = (game: Game, index: number): void => {
  const level = levelAt(index);
  const { health, staples, confetti } = game.player;
  game.levelIndex = index;
  game.level = level;
  game.doors = new Map();

  for (const [y, row] of level.tiles.entries()) {
    for (const [x, tile] of row.entries()) {
      if (tile === "door" || tile === "secret") {
        game.doors.set(tileKey(x, y), { openness: 0, opening: false });
      }
    }
  }

  game.player = { ...freshPlayer(level), health, staples, confetti };
  game.enemies = level.enemies.map(({ kind, x, y }) => createEnemy(kind, x, y, false));
  game.pickups = level.pickups.map(({ kind, x, y }) => ({ kind, x, y, taken: false }));
  game.printers = level.printers.map(({ x, y }) => ({ x, y, exploded: false }));
  game.memos = [];
  game.particles = [];
  game.popups = [];
  game.labels = [];
  game.smashed = new Set();
  game.bowlChain = 0;
  game.hitstop = 0;
  game.scare = 0;
  game.barkGap = 0;
  game.grace = GRACE_SECONDS;
  game.pityTimer = 0;
  game.combo = 0;
  game.comboTimer = 0;
  game.encoreTimer = 0;
  game.elevatorCalled = false;
  game.elevatorTimer = 0;
  game.ceo = createCeo();
  game.damageFlash = 0;
  game.pickupFlash = 0;
  game.hitMarker = 0;
  game.shake = 0;
  game.checkpoint = {
    staples,
    confetti,
    minutes: game.minutes,
    score: game.score,
    kills: game.kills,
    vinyls: game.vinyls,
    launches: game.launches,
  };
  game.message = "";
  game.messageTimer = 0;
};

const FLOOR_TEXTS = [
  "Doors just opened!! Where ARE you?",
  "Got us bracelets. Saved your spot.",
  "The opener is on. Someone is eyeing your spot.",
  "Lights went down for a second. I screamed.",
  "I can hear the intro tape. RUN.",
] as const;

const enterFloor = (game: Game): void => {
  const [floor = "", name = ""] = game.level.name.split(": ");
  const left = Math.ceil(minutesLeft(game));
  showBanner(game, floor.toUpperCase(), `${name}. ${left} minutes to showtime`, "gold");
  textFromMia(game, FLOOR_TEXTS[game.levelIndex] ?? "");
};

export const createGame = (startLevel = 0, startMinutes: number = CLOCK_START_MINUTES): Game => {
  const level = levelAt(startLevel);

  const game: Game = {
    screen: "title",
    startLevel,
    startMinutes,
    levelIndex: startLevel,
    level,
    doors: new Map(),
    player: freshPlayer(level),
    enemies: [],
    pickups: [],
    printers: [],
    memos: [],
    particles: [],
    popups: [],
    labels: [],
    banner: null,
    phone: null,
    smashed: new Set(),
    checkpoint: {
      staples: 0,
      confetti: 0,
      minutes: startMinutes,
      score: 0,
      kills: 0,
      vinyls: 0,
      launches: 0,
    },
    retries: 0,
    time: 0,
    minutes: startMinutes,
    kills: 0,
    launches: 0,
    longestBowl: 0,
    bowlChain: 0,
    hitstop: 0,
    scare: 0,
    barkGap: 0,
    grace: 0,
    pityTimer: 0,
    learnedLaunch: false,
    score: 0,
    bestScore: 0,
    combo: 0,
    comboTimer: 0,
    bestCombo: 0,
    encoreMeter: 0,
    encoreTimer: 0,
    vinyls: 0,
    retro: false,
    party: false,
    printerJoked: false,
    idleTimer: 0,
    elevatorCalled: false,
    elevatorTimer: 0,
    ceo: createCeo(),
    message: "",
    messageTimer: 0,
    lossReason: "",
    damageFlash: 0,
    pickupFlash: 0,
    hitMarker: 0,
    shake: 0,
    seed: 1989,
    sounds: [],
  };

  loadLevel(game, startLevel);

  return game;
};

const startRun = (game: Game): void => {
  game.player = freshPlayer(levelAt(game.startLevel));
  game.minutes = game.startMinutes;
  game.kills = 0;
  game.launches = 0;
  game.longestBowl = 0;
  game.learnedLaunch = false;
  game.score = 0;
  game.retries = 0;
  game.bestCombo = 0;
  game.vinyls = 0;
  game.printerJoked = false;
  game.encoreMeter = 0;
  loadLevel(game, game.startLevel);
  game.screen = "playing";
  enterFloor(game);
};

const retryLevel = (game: Game): void => {
  const { staples, confetti, minutes, score, kills, vinyls, launches } = game.checkpoint;
  game.retries += 1;
  game.player.health = Math.min(
    RETRY_MAX_HEALTH,
    PLAYER_MAX_HEALTH + game.retries * RETRY_HEALTH_STEP,
  );
  game.player.staples = Math.max(PLAYER_START_STAPLES, staples);
  game.player.confetti = Math.max(PLAYER_START_CONFETTI, confetti);
  const latest = RETRY_LATEST_MINUTES - (game.retries - 1) * RETRY_MINUTES_STEP;
  game.minutes = Math.max(CLOCK_START_MINUTES, Math.min(latest, minutes));
  game.score = score;
  game.kills = kills;
  game.vinyls = vinyls;
  game.launches = launches;
  loadLevel(game, game.levelIndex);
  game.screen = "playing";
  enterFloor(game);
};

export const formatClock = (minutes: number): string => {
  const whole = Math.floor(minutes);
  const hour = Math.floor(whole / 60) % 12;
  const minute = whole % 60;

  return `${hour === 0 ? 12 : hour}:${minute.toString().padStart(2, "0")} PM`;
};

export const minutesLeft = (game: Game): number => CONCERT_START_MINUTES - game.minutes;

export const ratingFor = (spareMinutes: number): Rating => {
  if (spareMinutes >= BACKSTAGE_MINUTES) {
    return "Backstage";
  }

  if (spareMinutes >= FRONT_ROW_MINUTES) {
    return "Front row";
  }

  return spareMinutes >= FLOOR_SEATS_MINUTES ? "Floor seats" : "Nosebleeds";
};

export interface Objective {
  readonly text: string;
  readonly target: Point;
}

export const objectiveOf = (game: Game): Objective => {
  if (game.elevatorCalled) {
    const seconds = Math.ceil(game.elevatorTimer);

    return {
      text: seconds > 0 ? `Hold out for the elevator: ${seconds}` : "Get in the elevator!",
      target: game.level.exit,
    };
  }

  if (game.player.hasKeycard) {
    return { text: `Get to the ${game.level.exitName}`, target: game.level.exit };
  }

  const keycard = game.pickups.find((pickup) => pickup.kind === "keycard" && !pickup.taken);

  if (keycard !== undefined) {
    return { text: "Grab the keycard", target: keycard };
  }

  const ceo = game.enemies.find((enemy) => enemy.kind === "ceo" && !enemy.dead);

  return { text: "Take down the CEO", target: ceo ?? game.level.exit };
};

const lose = (game: Game, reason: string): void => {
  game.screen = "lost";
  game.lossReason = reason;
  playSound(game, "lose");
};

const completeLevel = (game: Game): void => {
  if (game.levelIndex + 1 < LEVELS.length) {
    game.retries = 0;
    game.player.health = Math.max(
      game.player.health,
      Math.min(PLAYER_MAX_HEALTH, game.player.health + FLOOR_CLEAR_HEALTH),
    );
    loadLevel(game, game.levelIndex + 1);
    playSound(game, "level");
    enterFloor(game);

    return;
  }

  game.score += Math.max(0, Math.floor(minutesLeft(game))) * SPARE_MINUTE_POINTS;
  game.bestScore = Math.max(game.bestScore, game.score);
  game.screen = "won";
  playSound(game, "win");
};

const updateDoors = (game: Game, dt: number): void => {
  const { player } = game;

  for (const [key, door] of game.doors) {
    const offsetX = (key % LEVEL_SIZE) + 0.5 - player.x;
    const offsetY = Math.floor(key / LEVEL_SIZE) + 0.5 - player.y;
    const distance = Math.hypot(offsetX, offsetY);
    const facing = Math.cos(player.angle) * offsetX + Math.sin(player.angle) * offsetY;

    const near =
      distance <= DOOR_CLOSE_RANGE || (distance <= DOOR_RANGE && facing > distance * 0.5);

    const secret = tileAt(game, player.x + offsetX, player.y + offsetY) === "secret";

    if (near && !door.opening && !secret) {
      door.opening = true;
      playSound(game, "door", { x: player.x + offsetX, y: player.y + offsetY });
    }

    if (door.opening) {
      door.openness = Math.min(1, door.openness + dt / DOOR_OPEN_SECONDS);
    }
  }
};

const updateElevator = (game: Game, dt: number): void => {
  if (game.elevatorTimer <= 0) {
    return;
  }

  const before = game.elevatorTimer;
  game.elevatorTimer = Math.max(0, before - dt);

  if (before > ELEVATOR_WAVE_SECONDS && game.elevatorTimer <= ELEVATOR_WAVE_SECONDS) {
    replyAll(game);
  }

  if (game.elevatorTimer <= 0) {
    showBanner(game, "GOING DOWN", "The elevator is here", "blue");
    playSound(game, "level");
  }
};

const takeExit = (game: Game): boolean => {
  if (game.level.exitName !== "elevator" || (game.elevatorCalled && game.elevatorTimer <= 0)) {
    completeLevel(game);

    return true;
  }

  if (!game.elevatorCalled) {
    game.elevatorCalled = true;
    game.elevatorTimer = ELEVATOR_SECONDS;
    replyAll(game);
    showMessage(game, "Elevator called. Hold them off!");
  }

  return false;
};

const leavesFloor = (game: Game): boolean => {
  const { player, level } = game;

  if (Math.hypot(level.exit.x - player.x, level.exit.y - player.y) > EXIT_RANGE) {
    return false;
  }

  if (player.hasKeycard) {
    return takeExit(game);
  }

  if (game.messageTimer <= 0) {
    showMessage(game, "Need the keycard");
    playSound(game, "denied");
  }

  return false;
};

const applyPickup = (game: Game, pickup: Pickup): boolean => {
  const { player } = game;

  switch (pickup.kind) {
    case "coffee":
      if (player.health >= PLAYER_MAX_HEALTH) {
        return false;
      }

      player.health = Math.min(PLAYER_MAX_HEALTH, player.health + COFFEE_HEALTH);
      break;
    case "staples":
      if (player.staples >= PLAYER_MAX_STAPLES) {
        return false;
      }

      player.staples = Math.min(PLAYER_MAX_STAPLES, player.staples + STAPLES_AMMO);
      break;
    case "confetti":
      if (player.confetti >= PLAYER_MAX_CONFETTI) {
        return false;
      }

      player.confetti = Math.min(PLAYER_MAX_CONFETTI, player.confetti + CONFETTI_AMMO);
      break;
    case "keycard":
      player.hasKeycard = true;
      showMessage(game, `Reply-all! Run for the ${game.level.exitName}!`);
      replyAll(game);
      break;
    case "bracelet":
      rewindClock(game, BRACELET_MINUTES);
      showMessage(game, `Friendship bracelet! -${BRACELET_MINUTES} minutes`);
      break;
    case "vinyl":
      game.vinyls += 1;
      awardBonus(game, VINYL_POINTS, `Golden vinyl! ${game.vinyls} of ${LEVELS.length}`);
      break;
    case "cat":
      player.health += CAT_HEALTH;
      showMessage(game, `The office cat approves. +${CAT_HEALTH} health`);
      playSound(game, "meow");
      break;
  }

  return true;
};

const collectPickups = (game: Game): void => {
  const { player } = game;

  for (const pickup of game.pickups) {
    const near =
      Math.hypot(pickup.x - player.x, pickup.y - player.y) <= PICKUP_RANGE &&
      hasLineOfSight(game, player, pickup);

    if (!pickup.taken && near && applyPickup(game, pickup)) {
      pickup.taken = true;
      game.pickupFlash = 0.2;
      playSound(game, "pickup");
    }
  }
};

const turnPlayer = (game: Game, input: Input, dt: number): void => {
  game.player.angle += input.turn * PLAYER_TURN_SPEED * dt + input.mouseTurn;
};

const movePlayer = (game: Game, input: Input, dt: number): void => {
  const { player } = game;
  turnPlayer(game, input, dt);
  const dirX = Math.cos(player.angle);
  const dirY = Math.sin(player.angle);
  let moveX = dirX * input.forward - dirY * input.strafe;
  let moveY = dirY * input.forward + dirX * input.strafe;
  const length = Math.hypot(moveX, moveY);

  if (length > 1) {
    moveX /= length;
    moveY /= length;
  }

  if (player.dashBuffer > 0 && player.dashCooldown <= 0) {
    player.dashBuffer = 0;
    player.dashX = length > 0 ? moveX : dirX;
    player.dashY = length > 0 ? moveY : dirY;
    player.dashTimer = DASH_SECONDS;
    player.dashCooldown = DASH_COOLDOWN;
    playSound(game, "dash");
  }

  if (player.dashTimer > 0) {
    const seconds = Math.min(dt, player.dashTimer);
    moveBody(
      game,
      player,
      player.dashX * DASH_SPEED * seconds,
      player.dashY * DASH_SPEED * seconds,
    );

    revealSecretsNear(game, player.x, player.y, 0.5);

    for (const enemy of game.enemies) {
      const near = !enemy.dead && Math.hypot(enemy.x - player.x, enemy.y - player.y) <= DASH_RANGE;

      if (near && enemy.hurtTimer <= 0) {
        showLabel(game, "Ram!", enemy, "gold");
        damageEnemy(game, enemy, DASH_DAMAGE, player, 6, "heavy");
        shake(game, 0.2);
      }
    }

    return;
  }

  const speed = PLAYER_SPEED * (game.encoreTimer > 0 ? ENCORE_SPEED : 1);

  if (length > 0) {
    moveBody(game, player, moveX * speed * dt, moveY * speed * dt);
    player.walkPhase += dt * speed * 2.2;
  }
};

const updatePlayer = (game: Game, input: Input, dt: number): void => {
  const { player } = game;
  player.cooldown = Math.max(0, player.cooldown - dt);
  player.confettiCooldown = Math.max(0, player.confettiCooldown - dt);
  player.mercyTimer = Math.max(0, player.mercyTimer - dt);
  player.attackTimer = Math.max(0, player.attackTimer - dt);
  player.dashCooldown = Math.max(0, player.dashCooldown - dt);
  player.dashBuffer = Math.max(0, player.dashBuffer - dt);
  movePlayer(game, input, dt);

  if (input.encore && game.encoreTimer <= 0 && game.encoreMeter >= ENCORE_FULL) {
    game.encoreTimer = ENCORE_SECONDS;
    game.encoreMeter = 0;
    burst(game, player.x, player.y, 80, 5, null);
    showBanner(game, "ENCORE!", "Nobody can touch you", "gold");
    shake(game, 0.5);
    playSound(game, "encore");
  }

  if (input.confetti) {
    fireConfetti(game);
  }

  if (input.fire) {
    firePrimary(game);
  }

  player.dashTimer = Math.max(0, player.dashTimer - dt);
};

const updateIdle = (game: Game, input: Input, dt: number): void => {
  const active =
    input.forward !== 0 ||
    input.strafe !== 0 ||
    input.turn !== 0 ||
    input.mouseTurn !== 0 ||
    input.fire ||
    input.confetti ||
    input.dash;

  game.idleTimer = active ? 0 : game.idleTimer + dt;

  if (game.idleTimer >= IDLE_SECONDS) {
    game.idleTimer = 0;
    say(game, "Your status is now: Away");
  }
};

const applyCheat = (game: Game, cheat: Cheat): void => {
  if (cheat === "retro") {
    game.retro = !game.retro;
    showMessage(game, game.retro ? "1989 mode" : "Back to the present");
  } else {
    game.party = !game.party;
    showMessage(game, game.party ? "PARTY MODE" : "Party's over");
  }

  playSound(game, "secret");
};

const WARNING_TEXTS: Readonly<Record<(typeof PHONE_WARNINGS)[number], string>> = {
  30: "30 minutes!! I bought you a pretzel.",
  15: "15. MINUTES.",
  5: "It's starting it's starting it's STARTING",
};

const updateClock = (game: Game, dt: number): void => {
  const before = minutesLeft(game);
  game.minutes += dt * GAME_MINUTES_PER_SECOND;

  for (const warning of PHONE_WARNINGS) {
    if (before > warning && minutesLeft(game) <= warning) {
      textFromMia(game, WARNING_TEXTS[warning]);
    }
  }
};

const updateTimers = (game: Game, dt: number): void => {
  game.time += dt;
  updateClock(game, dt);
  game.grace = Math.max(0, game.grace - dt);
  game.pityTimer = Math.max(0, game.pityTimer - dt);
  game.messageTimer = Math.max(0, game.messageTimer - dt);
  game.encoreTimer = Math.max(0, game.encoreTimer - dt);

  if (game.encoreTimer <= 0) {
    game.comboTimer = Math.max(0, game.comboTimer - dt);
  }

  if (game.comboTimer <= 0) {
    game.combo = 0;
  }
};

const updateFeedback = (game: Game, dt: number): void => {
  game.damageFlash = Math.max(0, game.damageFlash - dt);
  game.pickupFlash = Math.max(0, game.pickupFlash - dt);
  game.hitMarker = Math.max(0, game.hitMarker - dt);
  game.shake = Math.max(0, game.shake - dt * 1.5);

  for (const particle of game.particles) {
    particle.life -= dt;
    particle.dz -= 5 * dt;
    particle.x += particle.dx * dt;
    particle.y += particle.dy * dt;
    particle.z = Math.max(0, particle.z + particle.dz * dt);
  }

  for (const popup of game.popups) {
    popup.life -= dt;
  }

  for (const label of game.labels) {
    label.life -= dt;
  }

  game.scare = Math.max(0, game.scare - dt);
  game.labels = game.labels.filter((label) => label.life > 0);
  game.particles = game.particles.filter((particle) => particle.life > 0);
  game.popups = game.popups.filter((popup) => popup.life > 0);
};

const updateCards = (game: Game, dt: number): void => {
  if (game.banner !== null) {
    game.banner.life -= dt;
    game.banner = game.banner.life > 0 ? game.banner : null;
  }

  if (game.phone !== null) {
    game.phone.life -= dt;
    game.phone = game.phone.life > 0 ? game.phone : null;
  }
};

export const update = (game: Game, input: Input, dt: number): void => {
  if (input.cheat !== null) {
    applyCheat(game, input.cheat);
  }

  if (game.screen === "title" || game.screen === "won") {
    if (input.start) {
      startRun(game);
    }

    return;
  }

  if (game.screen === "lost") {
    if (input.start) {
      retryLevel(game);
    }

    return;
  }

  if (game.screen === "paused") {
    if (input.start) {
      game.screen = "playing";
    }

    return;
  }

  if (input.pause) {
    game.screen = "paused";

    return;
  }

  if (leavesFloor(game)) {
    return;
  }

  updateCards(game, dt);

  if (input.dash) {
    game.player.dashBuffer = DASH_BUFFER;
  }

  if (game.hitstop > 0) {
    game.hitstop = Math.max(0, game.hitstop - dt);
    turnPlayer(game, input, dt);

    return;
  }

  updateTimers(game, dt);
  updateFeedback(game, dt);
  updateIdle(game, input, dt);
  updateElevator(game, dt);
  updateDoors(game, dt);
  updatePlayer(game, input, dt);
  collectPickups(game);
  updateEnemies(game, dt);
  updateMemos(game, dt);

  if (game.player.health <= 0) {
    lose(game, "You got pulled into a meeting.");

    return;
  }

  if (game.minutes >= CONCERT_START_MINUTES) {
    lose(game, "The show started without you.");
  }
};
