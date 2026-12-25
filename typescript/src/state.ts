import { ENCORE_SECONDS, MAX_PARTICLES, MELEE_WINDUP, MESSAGE_SECONDS } from "./config";
import type { EnemyKind, Level, PickupKind } from "./levels";

export type Screen = "title" | "playing" | "paused" | "won" | "lost";

export type SoundCue =
  | "stapler"
  | "keyboard"
  | "confetti"
  | "dash"
  | "encore"
  | "explosion"
  | "alarm"
  | "combo"
  | "secret"
  | "meow"
  | "hit"
  | "enemyDown"
  | "hurt"
  | "pickup"
  | "door"
  | "denied"
  | "memo"
  | "level"
  | "win"
  | "lose";

export type Weapon = "stapler" | "keyboard" | "confetti";

export type Cheat = "retro" | "party";

export interface Input {
  forward: number;
  strafe: number;
  turn: number;
  mouseTurn: number;
  fire: boolean;
  confetti: boolean;
  dash: boolean;
  encore: boolean;
  cheat: Cheat | null;
  start: boolean;
  pause: boolean;
}

export interface Player {
  x: number;
  y: number;
  angle: number;
  health: number;
  staples: number;
  confetti: number;
  hasKeycard: boolean;
  cooldown: number;
  confettiCooldown: number;
  attackTimer: number;
  weapon: Weapon;
  walkPhase: number;
  mercyTimer: number;
  dashTimer: number;
  dashCooldown: number;
  dashX: number;
  dashY: number;
}

export interface Enemy {
  readonly kind: EnemyKind;
  x: number;
  y: number;
  knockX: number;
  knockY: number;
  health: number;
  awake: boolean;
  dead: boolean;
  windup: number;
  meleeCooldown: number;
  memoCooldown: number;
  hurtTimer: number;
  attackTimer: number;
  walkPhase: number;
}

export interface Pickup {
  readonly kind: PickupKind;
  readonly x: number;
  readonly y: number;
  taken: boolean;
}

export interface Printer {
  readonly x: number;
  readonly y: number;
  exploded: boolean;
}

export interface Memo {
  x: number;
  y: number;
  dx: number;
  dy: number;
  readonly damage: number;
  returned: boolean;
  alive: boolean;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  life: number;
  readonly color: number;
}

export interface Popup {
  readonly text: string;
  life: number;
}

export interface Door {
  openness: number;
  opening: boolean;
}

export interface Checkpoint {
  readonly staples: number;
  readonly confetti: number;
  readonly minutes: number;
  readonly score: number;
  readonly kills: number;
  readonly vinyls: number;
}

export interface Game {
  screen: Screen;
  startLevel: number;
  startMinutes: number;
  levelIndex: number;
  level: Level;
  doors: Map<number, Door>;
  player: Player;
  enemies: Array<Enemy>;
  pickups: Array<Pickup>;
  printers: Array<Printer>;
  memos: Array<Memo>;
  particles: Array<Particle>;
  popups: Array<Popup>;
  checkpoint: Checkpoint;
  retries: number;
  time: number;
  minutes: number;
  kills: number;
  score: number;
  bestScore: number;
  combo: number;
  comboTimer: number;
  bestCombo: number;
  encoreMeter: number;
  encoreTimer: number;
  vinyls: number;
  retro: boolean;
  party: boolean;
  printerJoked: boolean;
  idleTimer: number;
  elevatorCalled: boolean;
  elevatorTimer: number;
  allHands: boolean;
  summonTimer: number;
  summonCount: number;
  message: string;
  messageTimer: number;
  lossReason: string;
  damageFlash: number;
  pickupFlash: number;
  hitMarker: number;
  shake: number;
  seed: number;
  sounds: Array<SoundCue>;
}

export interface EnemyStats {
  readonly name: string;
  readonly health: number;
  readonly speed: number;
  readonly meleeDamage: number;
  readonly meleeCooldown: number;
  readonly meleeMinutes: number;
  readonly memoDamage: number;
  readonly memoCooldown: number;
  readonly memoFan: number;
  readonly keepsDistance: boolean;
  readonly hitRadius: number;
  readonly knockback: number;
  readonly koMinutes: number;
  readonly points: number;
  readonly drop: PickupKind;
}

export const ENEMY_STATS: Readonly<Record<EnemyKind, EnemyStats>> = {
  intern: {
    name: "Intern",
    health: 20,
    speed: 3.4,
    meleeDamage: 6,
    meleeCooldown: 0.8,
    meleeMinutes: 0,
    memoDamage: 0,
    memoCooldown: 0,
    memoFan: 0,
    keepsDistance: false,
    hitRadius: 0.4,
    knockback: 1,
    koMinutes: 1,
    points: 100,
    drop: "staples",
  },
  manager: {
    name: "Middle manager",
    health: 50,
    speed: 2.4,
    meleeDamage: 10,
    meleeCooldown: 1.2,
    meleeMinutes: 3,
    memoDamage: 0,
    memoCooldown: 0,
    memoFan: 0,
    keepsDistance: false,
    hitRadius: 0.4,
    knockback: 0.7,
    koMinutes: 2,
    points: 250,
    drop: "confetti",
  },
  hr: {
    name: "HR rep",
    health: 30,
    speed: 2.2,
    meleeDamage: 0,
    meleeCooldown: 0,
    meleeMinutes: 0,
    memoDamage: 8,
    memoCooldown: 1.6,
    memoFan: 1,
    keepsDistance: true,
    hitRadius: 0.4,
    knockback: 1,
    koMinutes: 2,
    points: 200,
    drop: "coffee",
  },
  ceo: {
    name: "CEO",
    health: 600,
    speed: 2.6,
    meleeDamage: 18,
    meleeCooldown: 1,
    meleeMinutes: 0,
    memoDamage: 12,
    memoCooldown: 1.4,
    memoFan: 3,
    keepsDistance: false,
    hitRadius: 0.5,
    knockback: 0.1,
    koMinutes: 5,
    points: 2000,
    drop: "keycard",
  },
};

export const emptyInput = (): Input => ({
  forward: 0,
  strafe: 0,
  turn: 0,
  mouseTurn: 0,
  fire: false,
  confetti: false,
  dash: false,
  encore: false,
  cheat: null,
  start: false,
  pause: false,
});

export const createEnemy = (kind: EnemyKind, x: number, y: number, awake: boolean): Enemy => ({
  kind,
  x,
  y,
  knockX: 0,
  knockY: 0,
  health: ENEMY_STATS[kind].health,
  awake,
  dead: false,
  windup: 0,
  meleeCooldown: 0,
  memoCooldown: ENEMY_STATS[kind].memoCooldown * 0.5,
  hurtTimer: 0,
  attackTimer: 0,
  walkPhase: 0,
});

export const showMessage = (game: Game, message: string): void => {
  game.message = message;
  game.messageTimer = MESSAGE_SECONDS;
};

export const showPopup = (game: Game, text: string): void => {
  game.popups.unshift({ text, life: 1 });
  game.popups.length = Math.min(game.popups.length, 5);
};

export const shake = (game: Game, amount: number): void => {
  game.shake = Math.max(game.shake, amount);
};

export const random = (game: Game): number => {
  game.seed = (Math.imul(game.seed, 1_664_525) + 1_013_904_223) >>> 0;

  return game.seed / 4_294_967_296;
};

export const PAPER_COLOR = 5;

export const burst = (
  game: Game,
  x: number,
  y: number,
  count: number,
  speed: number,
  color: number | null,
): void => {
  for (let index = 0; index < count && game.particles.length < MAX_PARTICLES; index += 1) {
    const angle = random(game) * Math.PI * 2;
    const push = speed * (0.3 + random(game) * 0.7);
    game.particles.push({
      x,
      y,
      z: 0.35 + random(game) * 0.3,
      dx: Math.cos(angle) * push,
      dy: Math.sin(angle) * push,
      dz: 0.8 + random(game) * 2,
      life: 0.5 + random(game) * 0.7,
      color: color ?? Math.floor(random(game) * PAPER_COLOR),
    });
  }
};

export const isInvulnerable = (game: Game): boolean =>
  game.player.mercyTimer > 0 || game.player.dashTimer > 0 || game.encoreTimer > 0;

export const isWindingUp = (enemy: Enemy): boolean =>
  enemy.windup > 0 && enemy.windup <= MELEE_WINDUP;

export const encoreFraction = (game: Game): number =>
  game.encoreTimer > 0 ? game.encoreTimer / ENCORE_SECONDS : game.encoreMeter / 100;
