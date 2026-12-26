import { Context, Effect, Layer } from "effect";
import type { CanvasUnavailable } from "./canvas";
import { offscreenCanvas } from "./canvas";
import { CLOCK_START_MINUTES, CONCERT_START_MINUTES } from "./config";
import type { EnemyKind, PickupKind } from "./levels";
import { packed, INK } from "./palette";
import { LOOKS, paintPerson, PERSON_HEIGHT, PERSON_WIDTH, POSES } from "./people";
import type { Pose } from "./people";
import {
  paintBrokenPrinter,
  paintMemo,
  paintPrinter,
  PICKUP_PAINTERS,
  PROP_SIZE,
  WEAPON_HEIGHT,
  WEAPON_PAINTERS,
  WEAPON_WIDTH,
} from "./props";
import type { WeaponPicture } from "./props";
import {
  BEAM_FRAMES,
  CLOCK_SIZE,
  MOODS,
  NOTICE_COUNT,
  NOTICE_HEIGHT,
  NOTICE_WIDTH,
  paintCarpet,
  paintCeiling,
  paintClock,
  paintCubicle,
  paintDoor,
  paintElevator,
  paintGlass,
  paintNotice,
  paintStreet,
  paintVista,
  paintWall,
  paintWhiteboard,
  SKY_PHASES,
  THEMES,
  VISTA_PANELS,
  WALL_SIZE,
} from "./walls";
import type { Mood, Theme } from "./walls";

export interface Picture {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint32Array;
}

export type SpriteName =
  | `${EnemyKind}${number}-${Pose}`
  | PickupKind
  | "memo"
  | "printer"
  | "printer-dead";

export const CROWD_VARIANTS = 3;
export const CLOCK_STEP = 3;

export interface FloorPictures {
  readonly theme: Theme;
  readonly wall: Picture;
  readonly whiteboard: Picture;
  readonly secret: Picture;
  readonly carpet: Picture;
  readonly ceiling: Picture;
  readonly vistas: ReadonlyArray<Picture>;
}

export interface Pictures {
  readonly floors: ReadonlyArray<FloorPictures>;
  readonly glass: Picture;
  readonly door: Picture;
  readonly elevator: Picture;
  readonly street: Picture;
  readonly crowd: ReadonlyMap<`${number}-${Mood}`, Picture>;
  readonly clocks: ReadonlyArray<Picture>;
  readonly notices: ReadonlyArray<Picture>;
  readonly sprites: ReadonlyMap<SpriteName, Picture>;
  readonly weapons: ReadonlyMap<WeaponPicture, Picture>;
  readonly flying: Picture;
  readonly boss: Picture;
}

export class Assets extends Context.Service<Assets, Pictures>()("Assets.Service") {}

type Painter = (context: OffscreenCanvasRenderingContext2D, random: () => number) => void;

const seeded = (seed: number): (() => number) => {
  let state = seed >>> 0;

  return () => {
    state = (state + 0x6d_2b_79_f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;

    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
};

const paint = Effect.fn("Assets.paint")(function* (
  width: number,
  height: number,
  seed: number,
  painter: Painter,
) {
  const { context } = yield* offscreenCanvas(width, height);
  context.imageSmoothingEnabled = false;
  painter(context, seeded(seed));
  const data = context.getImageData(0, 0, width, height).data;
  const picture: Picture = { width, height, pixels: new Uint32Array(data.buffer) };

  return picture;
});

const outlined = ({ width, height, pixels }: Picture, thickness: number): Picture => {
  const result = new Uint32Array(pixels.length);
  const ink = packed(INK);

  const solid = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < width && y < height && (pixels[y * width + x] ?? 0) >>> 24 > 127;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;

      if (solid(x, y)) {
        result[index] = ((pixels[index] ?? 0) | 0xff_00_00_00) >>> 0;
        continue;
      }

      for (let reach = 1; reach <= thickness; reach += 1) {
        if (
          solid(x - reach, y) ||
          solid(x + reach, y) ||
          solid(x, y - reach) ||
          solid(x, y + reach)
        ) {
          result[index] = ink;
        }
      }
    }
  }

  return { width, height, pixels: result };
};

const shadeRound =
  (painter: Painter, width: number, height: number): Painter =>
  (context, random) => {
    painter(context, random);
    context.globalCompositeOperation = "source-atop";
    const across = context.createLinearGradient(width * 0.2, 0, width * 0.85, height * 0.25);
    across.addColorStop(0, "rgba(255,244,214,0.26)");
    across.addColorStop(0.35, "rgba(255,244,214,0)");
    across.addColorStop(0.55, "rgba(18,21,43,0)");
    across.addColorStop(1, "rgba(18,21,43,0.55)");
    context.fillStyle = across;
    context.fillRect(0, 0, width, height);
    const down = context.createLinearGradient(0, height * 0.5, 0, height);
    down.addColorStop(0, "rgba(18,21,43,0)");
    down.addColorStop(1, "rgba(18,21,43,0.35)");
    context.fillStyle = down;
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = "source-over";
  };

const paintSprite = (
  width: number,
  height: number,
  seed: number,
  painter: Painter,
): Effect.Effect<Picture, CanvasUnavailable> =>
  Effect.map(paint(width, height, seed, shadeRound(painter, width, height)), (picture) =>
    outlined(picture, 2),
  );

const wall = (seed: number, painter: Painter): Effect.Effect<Picture, CanvasUnavailable> =>
  paint(WALL_SIZE, WALL_SIZE, seed, painter);

const paintFloor = Effect.fn("Assets.paintFloor")(function* (theme: Theme, floor: number) {
  const vistas: Array<Picture> = [];

  for (let phase = 0; phase < SKY_PHASES; phase += 1) {
    for (let frame = 0; frame < BEAM_FRAMES; frame += 1) {
      vistas.push(
        yield* paint(
          WALL_SIZE * VISTA_PANELS,
          WALL_SIZE,
          40,
          paintVista(theme, floor, phase, frame),
        ),
      );
    }
  }

  const pictures: FloorPictures = {
    theme,
    wall: yield* wall(1, paintWall(theme)),
    whiteboard: yield* wall(4, paintWhiteboard(theme, false)),
    secret: yield* wall(4, paintWhiteboard(theme, true)),
    carpet: yield* wall(8, paintCarpet(theme)),
    ceiling: yield* wall(9, paintCeiling(theme)),
    vistas,
  };

  return pictures;
});

const ART_SCALE = 1.9;

const paintArt = (
  kind: EnemyKind,
  look: number,
  pose: Pose,
): Effect.Effect<Picture, CanvasUnavailable> =>
  paintSprite(
    Math.ceil(PERSON_WIDTH * ART_SCALE),
    Math.ceil(PERSON_HEIGHT * ART_SCALE),
    80,
    (context) => {
      context.scale(ART_SCALE, ART_SCALE);
      paintPerson(kind, look, pose)(context);
      context.setTransform(1, 0, 0, 1, 0, 0);
    },
  );

const ENEMY_KINDS: ReadonlyArray<EnemyKind> = ["intern", "manager", "hr", "ceo"];

const PICKUP_KINDS: ReadonlyArray<PickupKind> = [
  "coffee",
  "staples",
  "confetti",
  "keycard",
  "bracelet",
  "vinyl",
  "cat",
];

const WEAPONS: ReadonlyArray<WeaponPicture> = [
  "stapler",
  "stapler-fire",
  "keyboard",
  "keyboard-swing",
  "cannon",
];

const paintSprites = Effect.fn("Assets.paintSprites")(function* () {
  const sprites = new Map<SpriteName, Picture>();

  for (const kind of ENEMY_KINDS) {
    for (let look = 0; look < LOOKS; look += 1) {
      for (const pose of POSES) {
        sprites.set(
          `${kind}${look}-${pose}`,
          yield* paintSprite(PERSON_WIDTH, PERSON_HEIGHT, 10, paintPerson(kind, look, pose)),
        );
      }
    }
  }

  for (const kind of PICKUP_KINDS) {
    sprites.set(kind, yield* paintSprite(PROP_SIZE, PROP_SIZE, 20, PICKUP_PAINTERS[kind]));
  }

  sprites.set("memo", yield* paintSprite(PROP_SIZE, PROP_SIZE, 30, paintMemo));
  sprites.set("printer", yield* paintSprite(PROP_SIZE, PROP_SIZE, 31, paintPrinter));
  sprites.set("printer-dead", yield* paintSprite(PROP_SIZE, PROP_SIZE, 32, paintBrokenPrinter));

  return sprites;
});

export const assetsLayer = Layer.effect(
  Assets,
  Effect.gen(function* () {
    const crowd = new Map<`${number}-${Mood}`, Picture>();

    for (let variant = 0; variant < CROWD_VARIANTS; variant += 1) {
      for (const mood of MOODS) {
        crowd.set(`${variant}-${mood}`, yield* wall(50 + variant, paintCubicle(variant, mood)));
      }
    }

    const clocks: Array<Picture> = [];

    for (let time = CLOCK_START_MINUTES; time <= CONCERT_START_MINUTES; time += CLOCK_STEP) {
      clocks.push(yield* paint(CLOCK_SIZE, CLOCK_SIZE, 60, paintClock(time)));
    }

    const notices: Array<Picture> = [];

    for (let index = 0; index < NOTICE_COUNT; index += 1) {
      notices.push(yield* paint(NOTICE_WIDTH, NOTICE_HEIGHT, 61, paintNotice(index)));
    }

    const weapons = new Map<WeaponPicture, Picture>();

    for (const name of WEAPONS) {
      weapons.set(name, yield* paintSprite(WEAPON_WIDTH, WEAPON_HEIGHT, 70, WEAPON_PAINTERS[name]));
    }

    return Assets.of({
      floors: yield* Effect.forEach(THEMES, paintFloor),
      glass: yield* wall(3, paintGlass),
      door: yield* wall(5, paintDoor),
      elevator: yield* wall(6, paintElevator),
      street: yield* wall(7, paintStreet),
      crowd,
      clocks,
      notices,
      sprites: yield* paintSprites(),
      weapons,
      flying: yield* paintArt("manager", 0, "fly0"),
      boss: yield* paintArt("ceo", 0, "windup"),
    });
  }),
);
