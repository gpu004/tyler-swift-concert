import type { FloorPictures, Picture, Pictures, SpriteName } from "./assets";
import { CLOCK_STEP, CROWD_VARIANTS } from "./assets";
import { cameraFor, spotFor } from "./camera";
import type { Camera } from "./camera";
import {
  CLOCK_START_MINUTES,
  CONCERT_START_MINUTES,
  LEVEL_SIZE,
  VIEW_HEIGHT,
  VIEW_WIDTH,
} from "./config";
import type { Point, Tile } from "./levels";
import {
  AQUA,
  DUSK,
  GOLD,
  GREEN,
  INK,
  NAVY,
  packed,
  PAPER,
  PEACH,
  PINK,
  print,
  RED,
} from "./palette";
import type { Pose } from "./people";
import type { WeaponPicture } from "./props";
import { inLaunchRange, isWindingUp } from "./state";
import type { Enemy, Game } from "./state";
import { BEAM_FRAMES, SKY_PHASES, VISTA_PANELS } from "./walls";
import type { Mood, Theme } from "./walls";
import { doorAt, tileAt } from "./world";

const FOG_DISTANCE = 17;
const DARK_FOG = 0.34;
const MAX_STEPS = 64;
const OPAQUE = 0xff_00_00_00;
const FLOOR_WITHOUT_WINDOWS = 3;

export interface Frame {
  readonly pixels: Uint32Array;
  readonly depth: Float64Array;
}

export const createFrame = (pixels: Uint32Array): Frame => ({
  pixels,
  depth: new Float64Array(VIEW_WIDTH),
});

interface Scene {
  readonly game: Game;
  readonly assets: Pictures;
  readonly floor: FloorPictures;
  readonly camera: Camera;
  readonly frame: Frame;
  readonly reach: number;
  readonly light: Theme["light"];
}

const FOG = packed(NAVY);
const FOG_RED = FOG & 0xff;
const FOG_GREEN = (FOG >>> 8) & 0xff;
const FOG_BLUE = (FOG >>> 16) & 0xff;

const lightAt = (distance: number, reach: number): number =>
  Math.max(reach < FOG_DISTANCE ? 0.08 : 0.3, 1 - distance / reach);

const reachOf = (game: Game): number => {
  if (!game.level.dark || game.encoreTimer > 0) {
    return FOG_DISTANCE;
  }

  return FOG_DISTANCE * (game.player.attackTimer > 0 ? 0.7 : DARK_FOG);
};

const shade = (color: number, light: number, tint: Theme["light"]): number => {
  const dim = 1 - light;
  const red = Math.min(255, (color & 0xff) * light * tint[0] + FOG_RED * dim);
  const green = Math.min(255, ((color >>> 8) & 0xff) * light * tint[1] + FOG_GREEN * dim);
  const blue = Math.min(255, ((color >>> 16) & 0xff) * light * tint[2] + FOG_BLUE * dim);

  return (OPAQUE | (blue << 16) | (green << 8) | red) >>> 0;
};

const blend = (color: number, ink: number, amount: number): number => {
  const keep = 1 - amount;
  const red = (color & 0xff) * keep + (ink & 0xff) * amount;
  const green = ((color >>> 8) & 0xff) * keep + ((ink >>> 8) & 0xff) * amount;
  const blue = ((color >>> 16) & 0xff) * keep + ((ink >>> 16) & 0xff) * amount;

  return (OPAQUE | (blue << 16) | (green << 8) | red) >>> 0;
};

const drawPlane = (
  { camera, frame, reach, light }: Scene,
  picture: Picture,
  below: boolean,
  brightness: number,
): void => {
  const { pixels } = frame;
  const { width: size, pixels: texels } = picture;
  const mask = size - 1;
  const leftX = camera.dirX - camera.planeX;
  const leftY = camera.dirY - camera.planeY;
  const first = below ? camera.horizon + 1 : 0;
  const last = below ? VIEW_HEIGHT : camera.horizon;

  for (let y = Math.max(0, first); y < Math.min(VIEW_HEIGHT, last); y += 1) {
    const distance = (0.5 * camera.projection) / Math.abs(y - camera.horizon);
    const glow = lightAt(distance, reach) * brightness;
    const stepX = (distance * camera.planeX * 2 * size) / VIEW_WIDTH;
    const stepY = (distance * camera.planeY * 2 * size) / VIEW_WIDTH;
    let worldX = (camera.x + distance * leftX) * size;
    let worldY = (camera.y + distance * leftY) * size;
    let index = y * VIEW_WIDTH;

    for (let x = 0; x < VIEW_WIDTH; x += 1) {
      const texel = texels[(Math.floor(worldY) & mask) * size + (Math.floor(worldX) & mask)] ?? 0;
      pixels[index] = shade(texel, glow, light);
      worldX += stepX;
      worldY += stepY;
      index += 1;
    }
  }
};

const moodOf = (game: Game, tileX: number, tileY: number): Mood => {
  if (game.scare > 0) {
    return "duck";
  }

  const beat = Math.floor(game.time * (game.combo >= 3 ? 5 : 1.3) + tileX * 0.7 + tileY * 0.4) % 2;

  if (game.combo >= 3 || game.encoreTimer > 0) {
    return beat === 0 ? "cheer0" : "cheer1";
  }

  return beat === 0 ? "idle0" : "idle1";
};

interface Decal {
  readonly picture: Picture;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

interface Surface {
  readonly picture: Picture;
  readonly panel: number;
  readonly panels: number;
  readonly decal: Decal | null;
}

const vistaFor = ({ game, floor }: Scene): Picture => {
  const spent = (game.minutes - CLOCK_START_MINUTES) / (CONCERT_START_MINUTES - CLOCK_START_MINUTES);
  const phase = Math.min(SKY_PHASES - 1, Math.max(0, Math.floor(spent * SKY_PHASES)));
  const beam = Math.floor(game.time * 4) % BEAM_FRAMES;

  return floor.vistas[phase * BEAM_FRAMES + beam] ?? floor.wall;
};

const decalFor = ({ game, assets }: Scene, spot: number): Decal | null => {
  if (spot < 2) {
    const step = Math.floor((game.minutes - CLOCK_START_MINUTES) / CLOCK_STEP);
    const picture = assets.clocks[Math.min(assets.clocks.length - 1, Math.max(0, step))];

    return picture === undefined
      ? null
      : { picture, left: 0.32, top: 0.13, width: 0.36, height: 0.36 };
  }

  const picture = assets.notices[spot - 2];

  return picture === undefined
    ? null
    : { picture, left: 0.25, top: 0.1, width: 0.46, height: 0.5 };
};

const concreteSurface = (
  scene: Scene,
  mapX: number,
  mapY: number,
  vertical: boolean,
  flipped: boolean,
): Surface => {
  const { game, floor } = scene;
  const outer = mapX === 0 || mapY === 0 || mapX === LEVEL_SIZE - 1 || mapY === LEVEL_SIZE - 1;
  const along = vertical ? mapX : mapY;

  if (outer && game.levelIndex !== FLOOR_WITHOUT_WINDOWS && along % 6 !== 5) {
    const panel = along % VISTA_PANELS;

    return {
      picture: vistaFor(scene),
      panel: flipped ? VISTA_PANELS - 1 - panel : panel,
      panels: VISTA_PANELS,
      decal: null,
    };
  }

  const spot = (mapX * 7 + mapY * 13 + (vertical ? 5 : 0)) % 9;

  return { picture: floor.wall, panel: 0, panels: 1, decal: decalFor(scene, spot) };
};

const plain = (picture: Picture): Surface => ({ picture, panel: 0, panels: 1, decal: null });

const surfaceFor = (
  scene: Scene,
  tile: Tile,
  mapX: number,
  mapY: number,
  vertical: boolean,
  flipped: boolean,
): Surface => {
  const { game, assets, floor } = scene;

  switch (tile) {
    case "exit":
      return plain(game.level.exitName === "elevator" ? assets.elevator : assets.street);
    case "cubicle": {
      const variant = (mapX * 5 + mapY * 3) % CROWD_VARIANTS;

      return plain(assets.crowd.get(`${variant}-${moodOf(game, mapX, mapY)}`) ?? floor.wall);
    }

    case "glass":
      return plain(assets.glass);
    case "door":
      return plain(assets.door);
    case "whiteboard":
      return plain(floor.whiteboard);
    case "secret":
      return plain(floor.secret);
    case "concrete":
    case "floor":
      return concreteSurface(scene, mapX, mapY, vertical, flipped);
  }
};

const drawColumn = (
  { camera, frame, light }: Scene,
  column: number,
  { picture, panel, panels, decal }: Surface,
  u: number,
  distance: number,
  glow: number,
): void => {
  const height = camera.projection / distance;
  const top = camera.horizon - height / 2;
  const start = Math.max(0, Math.ceil(top));
  const end = Math.min(VIEW_HEIGHT, Math.ceil(top + height));
  const { width, height: rows, pixels: texels } = picture;
  const across = Math.min(width - 1, Math.floor(((panel + u) / panels) * width));
  const step = rows / height;
  let v = (start - top) * step;
  let index = start * VIEW_WIDTH + column;
  const inDecal = decal !== null && u >= decal.left && u < decal.left + decal.width;

  for (let y = start; y < end; y += 1) {
    const row = Math.min(rows - 1, Math.floor(v));
    let texel = texels[row * width + across] ?? 0;

    if (inDecal) {
      const down = (v / rows - decal.top) / decal.height;

      if (down >= 0 && down < 1) {
        const art = decal.picture;
        const artX = Math.floor(((u - decal.left) / decal.width) * art.width);
        const pixel = art.pixels[Math.floor(down * art.height) * art.width + artX] ?? 0;
        texel = pixel >>> 24 > 127 ? pixel : texel;
      }
    }

    frame.pixels[index] = shade(texel, glow, light);
    index += VIEW_WIDTH;
    v += step;
  }
};

const drawWalls = (scene: Scene): void => {
  const { game, camera, frame, reach } = scene;

  for (let column = 0; column < VIEW_WIDTH; column += 1) {
    const offset = (2 * column) / VIEW_WIDTH - 1;
    const rayX = camera.dirX + camera.planeX * offset;
    const rayY = camera.dirY + camera.planeY * offset;
    let mapX = Math.floor(camera.x);
    let mapY = Math.floor(camera.y);
    const deltaX = rayX === 0 ? Number.POSITIVE_INFINITY : Math.abs(1 / rayX);
    const deltaY = rayY === 0 ? Number.POSITIVE_INFINITY : Math.abs(1 / rayY);
    const stepX = rayX < 0 ? -1 : 1;
    const stepY = rayY < 0 ? -1 : 1;
    let sideX = rayX < 0 ? (camera.x - mapX) * deltaX : (mapX + 1 - camera.x) * deltaX;
    let sideY = rayY < 0 ? (camera.y - mapY) * deltaY : (mapY + 1 - camera.y) * deltaY;
    let distance = FOG_DISTANCE * 4;
    let tile: Tile = "concrete";
    let u = 0;
    let vertical = false;

    for (let steps = 0; steps < MAX_STEPS; steps += 1) {
      if (sideX < sideY) {
        distance = sideX;
        sideX += deltaX;
        mapX += stepX;
        vertical = false;
      } else {
        distance = sideY;
        sideY += deltaY;
        mapY += stepY;
        vertical = true;
      }

      tile = tileAt(game, mapX, mapY);

      if (tile === "floor") {
        continue;
      }

      const hit = vertical ? camera.x + distance * rayX : camera.y + distance * rayY;
      u = hit - Math.floor(hit);

      if (tile === "door" || tile === "secret") {
        const openness = doorAt(game, mapX, mapY)?.openness ?? 0;

        if (u < openness) {
          continue;
        }

        u -= openness;
      }

      break;
    }

    const flipped = vertical ? rayY > 0 : rayX < 0;
    frame.depth[column] = distance;

    drawColumn(
      scene,
      column,
      surfaceFor(scene, tile, mapX, mapY, vertical, flipped),
      flipped ? 1 - u : u,
      Math.max(0.02, distance),
      lightAt(distance, reach) * (vertical ? 0.84 : 1),
    );
  }
};

interface Billboard {
  readonly x: number;
  readonly y: number;
  readonly sprite: SpriteName | "beam";
  readonly size: number;
  readonly lift: number;
  readonly flash: number;
  readonly ink: number;
}

const poseOf = (game: Game, enemy: Enemy): Pose => {
  if (enemy.flight > 0) {
    return (["fly0", "fly1", "fly2", "fly3"] as const)[Math.floor(game.time * 18) % 4] ?? "fly0";
  }

  if (enemy.dead) {
    return "dead";
  }

  if (enemy.hurtTimer > 0) {
    return "hurt";
  }

  if (enemy.dizzyTimer > 0) {
    return "dizzy";
  }

  if (isWindingUp(enemy) || (enemy.kind === "ceo" && game.ceo.chargeWindup > 0)) {
    return "windup";
  }

  if (enemy.attackTimer > 0 || (enemy.kind === "ceo" && game.ceo.charge > 0)) {
    return "strike";
  }

  return (
    (["walk0", "walk1", "walk2", "walk3"] as const)[Math.floor(enemy.walkPhase * 1.4) % 4] ??
    "walk0"
  );
};

const PAPER_INK = packed(PAPER);
const RED_INK = packed(RED);
const GOLD_INK = packed(GOLD);
const AQUA_INK = packed(AQUA);

const enemyBillboard = (game: Game, enemy: Enemy): Billboard => {
  const throbbing = inLaunchRange(enemy) && Math.floor(game.time * 9) % 2 === 0;
  const shielded = enemy.kind === "ceo" && game.ceo.shield > 0;

  return {
    x: enemy.x,
    y: enemy.y,
    sprite: `${enemy.kind}${enemy.look}-${poseOf(game, enemy)}`,
    size: enemy.kind === "ceo" ? 1 : 0.88,
    lift: enemy.flight > 0 ? 0.12 + Math.sin((enemy.flight / 0.7) * Math.PI) * 0.16 : 0,
    flash: enemy.hurtTimer > 0.06 ? 0.75 : shielded || throbbing ? 0.4 : 0,
    ink: shielded ? GOLD_INK : enemy.hurtTimer > 0.06 ? PAPER_INK : RED_INK,
  };
};

const beamAt = ({ x, y }: Point, ink: number): Billboard => ({
  x,
  y,
  sprite: "beam",
  size: 1,
  lift: 0,
  flash: 0,
  ink,
});

const collectBillboards = (game: Game): Array<Billboard> => {
  const billboards = game.enemies.map((enemy) => enemyBillboard(game, enemy));

  const place = (point: Point, sprite: SpriteName, size: number, lift: number): void => {
    billboards.push({ x: point.x, y: point.y, sprite, size, lift, flash: 0, ink: 0 });
  };

  for (const pickup of game.pickups) {
    if (pickup.taken && pickup.kind !== "cat") {
      continue;
    }

    const big = pickup.kind === "vinyl" || pickup.kind === "keycard";
    const bounce = pickup.kind === "cat" ? 0 : 0.06 + Math.sin(game.time * 4 + pickup.x) * 0.04;
    place(pickup, pickup.kind, big ? 0.42 : 0.32, bounce);

    if (pickup.kind === "keycard") {
      billboards.push(beamAt(pickup, GOLD_INK));
    }
  }

  for (const printer of game.printers) {
    place(printer, printer.exploded ? "printer-dead" : "printer", 0.55, 0);
  }

  for (const memo of game.memos) {
    place(memo, "memo", 0.27, 0.36);
  }

  if (game.player.hasKeycard) {
    const { exit } = game.level;
    const back = 0.75;
    const inwardX = exit.x > LEVEL_SIZE - 1 ? -back : exit.x < 1 ? back : 0;
    const inwardY = exit.y > LEVEL_SIZE - 1 ? -back : exit.y < 1 ? back : 0;
    billboards.push(beamAt({ x: exit.x + inwardX, y: exit.y + inwardY }, AQUA_INK));
  }

  return billboards;
};

const BEAM_WIDTH = 0.42;

const drawBeam = (scene: Scene, ink: number, center: number, scale: number, depth: number): void => {
  const { camera, frame, game } = scene;
  const half = (scale * BEAM_WIDTH) / 2;
  const top = Math.max(0, Math.floor(camera.horizon - scale / 2));
  const bottom = Math.min(VIEW_HEIGHT, Math.ceil(camera.horizon + scale / 2));
  const pulse = 0.5 + Math.sin(game.time * 5) * 0.12;

  for (
    let x = Math.max(0, Math.ceil(center - half));
    x < Math.min(VIEW_WIDTH, center + half);
    x += 1
  ) {
    if (depth >= (frame.depth[x] ?? 0)) {
      continue;
    }

    const amount = pulse * (1 - Math.abs(x - center) / half) ** 0.6;

    for (let y = top; y < bottom; y += 1) {
      const index = y * VIEW_WIDTH + x;
      frame.pixels[index] = blend(frame.pixels[index] ?? 0, ink, amount);
    }
  }
};

const drawSprite = (
  { camera, frame, reach, light }: Scene,
  picture: Picture,
  { size, lift, flash, ink }: Billboard,
  center: number,
  scale: number,
  depth: number,
): void => {
  const height = scale * size;
  const width = (height * picture.width) / picture.height;
  const bottom = camera.horizon + scale * (0.5 - lift);
  const top = bottom - height;
  const left = center - width / 2;
  const glow = Math.max(0.45, lightAt(depth, reach));
  const startY = Math.max(0, Math.ceil(top));
  const endY = Math.min(VIEW_HEIGHT, Math.ceil(bottom));
  const endX = Math.min(VIEW_WIDTH, Math.ceil(left + width));

  for (let x = Math.max(0, Math.ceil(left)); x < endX; x += 1) {
    if (depth >= (frame.depth[x] ?? 0)) {
      continue;
    }

    const across = Math.min(picture.width - 1, Math.floor(((x - left) / width) * picture.width));

    for (let y = startY; y < endY; y += 1) {
      const row = Math.min(picture.height - 1, Math.floor(((y - top) / height) * picture.height));
      const texel = picture.pixels[row * picture.width + across] ?? 0;

      if (texel >>> 24 < 128) {
        continue;
      }

      const lit = shade(texel, glow, light);
      frame.pixels[y * VIEW_WIDTH + x] = flash > 0 ? blend(lit, ink, flash) : lit;
    }
  }
};

const drawBillboards = (scene: Scene): void => {
  const visible = collectBillboards(scene.game).flatMap((billboard) => {
    const spot = spotFor(scene.camera, billboard);

    return spot === null ? [] : [{ billboard, spot }];
  });

  visible.sort((left, right) => right.spot.depth - left.spot.depth);

  for (const { billboard, spot } of visible) {
    if (billboard.sprite === "beam") {
      drawBeam(scene, billboard.ink, spot.x, spot.scale, spot.depth);
      continue;
    }

    const picture = scene.assets.sprites.get(billboard.sprite);

    if (picture !== undefined) {
      drawSprite(scene, picture, billboard, spot.x, spot.scale, spot.depth);
    }
  }
};

const PARTICLE_INKS = [PINK, GOLD, AQUA, GREEN, PEACH, PAPER].map(packed);

const drawParticles = ({ game, camera, frame }: Scene): void => {
  for (const particle of game.particles) {
    const spot = spotFor(camera, particle);

    if (spot === null || spot.depth < 0.25) {
      continue;
    }

    const x = Math.floor(spot.x);
    const y = Math.floor(camera.horizon + (0.5 - particle.z) * spot.scale);
    const size = Math.max(1, Math.min(9, Math.round(spot.scale * 0.032)));
    const ink = PARTICLE_INKS[particle.color] ?? PAPER_INK;

    for (let column = Math.max(0, x); column < Math.min(VIEW_WIDTH, x + size); column += 1) {
      if (spot.depth >= (frame.depth[column] ?? 0)) {
        continue;
      }

      for (let row = Math.max(0, y); row < Math.min(VIEW_HEIGHT, y + size); row += 1) {
        frame.pixels[row * VIEW_WIDTH + column] = ink;
      }
    }
  }
};

const weaponOf = (game: Game): WeaponPicture => {
  const { player } = game;

  if (player.attackTimer > 0 && player.weapon === "confetti") {
    return "cannon";
  }

  if (player.staples > 0 || game.encoreTimer > 0) {
    return player.attackTimer > 0 ? "stapler-fire" : "stapler";
  }

  return player.attackTimer > 0 ? "keyboard-swing" : "keyboard";
};

const drawWeapon = ({ game, assets, frame }: Scene, sway: number): void => {
  const { player } = game;
  const picture = assets.weapons.get(weaponOf(game));

  if (picture === undefined) {
    return;
  }

  const kick = player.attackTimer > 0 ? (player.weapon === "confetti" ? 16 : 6) : 0;
  const bobX = Math.sin(player.walkPhase * 0.5) * 7;
  const bobY = Math.abs(Math.cos(player.walkPhase * 0.5)) * 6;
  const left = Math.round(VIEW_WIDTH / 2 - 34 + bobX + sway + kick);
  const top = Math.round(VIEW_HEIGHT - picture.height + 22 + bobY + kick);

  for (let y = Math.max(0, top); y < VIEW_HEIGHT; y += 1) {
    for (let x = 0; x < picture.width; x += 1) {
      const texel = picture.pixels[(y - top) * picture.width + x] ?? 0;
      const column = left + x;

      if (texel >>> 24 > 127 && column >= 0 && column < VIEW_WIDTH) {
        frame.pixels[y * VIEW_WIDTH + column] = texel;
      }
    }
  }
};

const buildVignette = (): Float32Array => {
  const weights = new Float32Array(VIEW_WIDTH * VIEW_HEIGHT);

  for (let y = 0; y < VIEW_HEIGHT; y += 1) {
    for (let x = 0; x < VIEW_WIDTH; x += 1) {
      const offsetX = (x / VIEW_WIDTH - 0.5) * 2;
      const offsetY = (y / VIEW_HEIGHT - 0.5) * 2;
      const distance = Math.hypot(offsetX, offsetY) / Math.SQRT2;
      weights[y * VIEW_WIDTH + x] = Math.max(0, (distance - 0.45) / 0.55);
    }
  }

  return weights;
};

const VIGNETTE = buildVignette();

const drawVignette = ({ pixels }: Frame, ink: number, amount: number): void => {
  for (let index = 0; index < pixels.length; index += 1) {
    const weight = Math.min(0.95, (VIGNETTE[index] ?? 0) * amount);

    if (weight > 0.02) {
      pixels[index] = blend(pixels[index] ?? 0, ink, weight);
    }
  }
};

const applyRetro = ({ pixels }: Frame): void => {
  const half = pixels.length / 2;

  for (let index = 0; index < pixels.length; index += 1) {
    const color = pixels[index] ?? 0;
    const light = ((color & 0xff) + ((color >>> 8) & 0xff) + ((color >>> 16) & 0xff)) / 765;
    const above = index < half;
    const red = above ? Math.min(255, 24 + light * 310) : light * 130;
    const green = above ? light * light * 150 : Math.min(255, light * 380);
    const blue = Math.min(255, 70 + light * (above ? 150 : 330));
    pixels[index] = (OPAQUE | (blue << 16) | (green << 8) | red) >>> 0;
  }
};

const applyDisco = (game: Game, { pixels }: Frame): void => {
  for (let x = 0; x < VIEW_WIDTH; x += 1) {
    const phase = x * 0.014 + game.time * 5;
    const red = 0.9 + Math.sin(phase) * 0.4;
    const green = 0.8 + Math.sin(phase + 2.1) * 0.35;
    const blue = 0.95 + Math.sin(phase + 4.2) * 0.4;

    for (let index = x; index < pixels.length; index += VIEW_WIDTH) {
      const color = pixels[index] ?? 0;
      const newRed = Math.min(255, (color & 0xff) * red);
      const newGreen = Math.min(255, ((color >>> 8) & 0xff) * green);
      const newBlue = Math.min(255, ((color >>> 16) & 0xff) * blue);
      pixels[index] = (OPAQUE | (newBlue << 16) | (newGreen << 8) | newRed) >>> 0;
    }
  }
};

const CALM_VIGNETTE = 0.55;
const DARK_INK = packed(INK);
const PAUSE_INK = packed(DUSK);

export const renderView = (game: Game, assets: Pictures, frame: Frame, sway: number): void => {
  const floor = assets.floors[game.levelIndex];

  if (floor === undefined) {
    return;
  }

  const scene: Scene = {
    game,
    assets,
    floor,
    camera: cameraFor(game),
    frame,
    reach: reachOf(game),
    light: floor.theme.light,
  };

  frame.pixels.fill(FOG);
  drawPlane(scene, floor.carpet, true, 1);
  drawPlane(scene, floor.ceiling, false, 0.92);
  drawWalls(scene);
  drawBillboards(scene);
  drawParticles(scene);

  if (game.party || game.encoreTimer > 0) {
    applyDisco(game, frame);
  }

  drawVignette(frame, DARK_INK, CALM_VIGNETTE);
  drawWeapon(scene, sway);

  if (game.damageFlash > 0) {
    drawVignette(frame, RED_INK, game.damageFlash * 5);
  } else if (game.pickupFlash > 0) {
    drawVignette(frame, GOLD_INK, game.pickupFlash * 4);
  }

  if (game.retro) {
    applyRetro(frame);
  }

  if (game.screen === "paused") {
    for (let index = 0; index < frame.pixels.length; index += 1) {
      frame.pixels[index] = blend(frame.pixels[index] ?? 0, PAUSE_INK, 0.6);
    }
  }

  print(frame.pixels, VIEW_WIDTH);
};
