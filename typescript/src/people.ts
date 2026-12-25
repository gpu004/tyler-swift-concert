import type { EnemyKind } from "./levels";
import {
  AQUA,
  BROWN,
  CREAM,
  DUSK,
  GOLD,
  GREEN,
  INK,
  MIST,
  NAVY,
  ORANGE,
  PAPER,
  PEACH,
  PERIWINKLE,
  PINE,
  PINK,
  PLUM,
  RED,
  SAND,
  SLATE,
  TAN,
  TEAL,
  UMBER,
  VIOLET,
  WINE,
} from "./palette";

export const PERSON_WIDTH = 112;
export const PERSON_HEIGHT = 128;
export const LOOKS = 3;

export type Pose =
  | "walk0"
  | "walk1"
  | "walk2"
  | "walk3"
  | "windup"
  | "strike"
  | "hurt"
  | "dizzy"
  | "fly0"
  | "fly1"
  | "fly2"
  | "fly3"
  | "dead";

export const POSES: ReadonlyArray<Pose> = [
  "walk0",
  "walk1",
  "walk2",
  "walk3",
  "windup",
  "strike",
  "hurt",
  "dizzy",
  "fly0",
  "fly1",
  "fly2",
  "fly3",
  "dead",
];

type Context = OffscreenCanvasRenderingContext2D;
type Joint = readonly [number, number];

interface Look {
  readonly skin: string;
  readonly hair: string;
  readonly top: string;
  readonly legs: string;
  readonly accent: string;
  readonly cut: "short" | "curly" | "long" | "bun" | "bald" | "slick" | "cap";
}

const LOOKBOOK: Readonly<Record<EnemyKind, readonly [Look, Look, Look]>> = {
  intern: [
    { skin: PEACH, hair: BROWN, top: GREEN, legs: SLATE, accent: GOLD, cut: "curly" },
    { skin: UMBER, hair: INK, top: TEAL, legs: SAND, accent: ORANGE, cut: "cap" },
    { skin: TAN, hair: INK, top: ORANGE, legs: NAVY, accent: AQUA, cut: "long" },
  ],
  manager: [
    { skin: PEACH, hair: UMBER, top: PAPER, legs: SLATE, accent: RED, cut: "bald" },
    { skin: BROWN, hair: INK, top: MIST, legs: PLUM, accent: GOLD, cut: "short" },
    { skin: TAN, hair: SAND, top: CREAM, legs: UMBER, accent: TEAL, cut: "short" },
  ],
  hr: [
    { skin: TAN, hair: INK, top: VIOLET, legs: PLUM, accent: PINK, cut: "bun" },
    { skin: PEACH, hair: RED, top: PINE, legs: INK, accent: GOLD, cut: "bun" },
    { skin: UMBER, hair: INK, top: WINE, legs: PLUM, accent: AQUA, cut: "long" },
  ],
  ceo: [
    { skin: PEACH, hair: MIST, top: NAVY, legs: INK, accent: GOLD, cut: "slick" },
    { skin: PEACH, hair: MIST, top: NAVY, legs: INK, accent: GOLD, cut: "slick" },
    { skin: PEACH, hair: MIST, top: NAVY, legs: INK, accent: GOLD, cut: "slick" },
  ],
};

interface Build {
  readonly shoulders: number;
  readonly waist: number;
  readonly hips: number;
  readonly shoulderY: number;
  readonly hipY: number;
  readonly headY: number;
  readonly head: number;
  readonly arm: number;
  readonly leg: number;
}

const BUILDS: Readonly<Record<EnemyKind, Build>> = {
  intern: {
    shoulders: 13,
    waist: 10,
    hips: 9,
    shoulderY: 46,
    hipY: 78,
    headY: 27,
    head: 12,
    arm: 7,
    leg: 8,
  },
  manager: {
    shoulders: 18,
    waist: 23,
    hips: 17,
    shoulderY: 44,
    hipY: 84,
    headY: 26,
    head: 12,
    arm: 10,
    leg: 11,
  },
  hr: {
    shoulders: 14,
    waist: 9,
    hips: 13,
    shoulderY: 42,
    hipY: 80,
    headY: 24,
    head: 11,
    arm: 6,
    leg: 8,
  },
  ceo: {
    shoulders: 29,
    waist: 18,
    hips: 14,
    shoulderY: 38,
    hipY: 82,
    headY: 21,
    head: 11,
    arm: 13,
    leg: 12,
  },
};

interface Rig {
  readonly leftHand: Joint;
  readonly rightHand: Joint;
  readonly leftElbow: Joint;
  readonly rightElbow: Joint;
  readonly leftFoot: Joint;
  readonly rightFoot: Joint;
  readonly lean: number;
  readonly bob: number;
  readonly face: "plain" | "shout" | "ouch" | "dizzy";
}

const CENTER = PERSON_WIDTH / 2;
const GROUND = 122;

const walkRig = (step: number, build: Build): Rig => {
  const swing = [1, 0, -1, 0][step] ?? 0;
  const lift = step % 2 === 1 ? -2 : 0;
  const reach = build.shoulders + 5;

  return {
    leftElbow: [-reach, 18],
    rightElbow: [reach, 18],
    leftHand: [-reach + 1 + swing * 2, 34 - Math.abs(swing) * 3 - swing * 4],
    rightHand: [reach - 1 + swing * 2, 34 - Math.abs(swing) * 3 + swing * 4],
    leftFoot: [-build.hips + 1 - swing * 2, GROUND - (swing > 0 ? 9 : 0)],
    rightFoot: [build.hips - 1 - swing * 2, GROUND - (swing < 0 ? 9 : 0)],
    lean: swing * 1.5,
    bob: lift,
    face: "plain",
  };
};

const rigFor = (pose: Pose, build: Build): Rig => {
  const reach = build.shoulders + 7;

  switch (pose) {
    case "walk0":
      return walkRig(0, build);
    case "walk1":
      return walkRig(1, build);
    case "walk2":
      return walkRig(2, build);
    case "walk3":
      return walkRig(3, build);
    case "windup":
      return {
        leftElbow: [-reach - 6, -8],
        rightElbow: [reach + 6, -8],
        leftHand: [-reach + 1, -30],
        rightHand: [reach - 1, -30],
        leftFoot: [-build.hips - 4, GROUND],
        rightFoot: [build.hips + 4, GROUND],
        lean: 0,
        bob: 1,
        face: "shout",
      };
    case "strike":
      return {
        leftElbow: [-reach - 1, 10],
        rightElbow: [reach + 1, 10],
        leftHand: [-8, 22],
        rightHand: [8, 22],
        leftFoot: [-build.hips - 7, GROUND],
        rightFoot: [build.hips + 5, GROUND - 4],
        lean: 0,
        bob: 6,
        face: "shout",
      };
    case "hurt":
      return {
        leftElbow: [-reach - 5, 6],
        rightElbow: [reach + 3, 12],
        leftHand: [-reach - 14, -4],
        rightHand: [reach + 14, 6],
        leftFoot: [-build.hips - 5, GROUND],
        rightFoot: [build.hips + 8, GROUND - 6],
        lean: 7,
        bob: 2,
        face: "ouch",
      };
    case "dizzy":
      return {
        leftElbow: [-reach, 18],
        rightElbow: [reach, 18],
        leftHand: [-reach - 2, 38],
        rightHand: [reach + 2, 38],
        leftFoot: [-build.hips - 3, GROUND],
        rightFoot: [build.hips + 3, GROUND],
        lean: -6,
        bob: 7,
        face: "dizzy",
      };
    case "fly0":
    case "fly1":
    case "fly2":
    case "fly3":
    default:
      return {
        leftElbow: [-reach - 5, 0],
        rightElbow: [reach + 6, 4],
        leftHand: [-reach - 14, -14],
        rightHand: [reach + 15, -8],
        leftFoot: [-build.hips - 15, GROUND - 5],
        rightFoot: [build.hips + 15, GROUND - 12],
        lean: 0,
        bob: 0,
        face: pose === "dead" ? "dizzy" : "ouch",
      };
  }
};

const limb = (
  context: Context,
  points: ReadonlyArray<Joint>,
  width: number,
  color: string,
): void => {
  context.strokeStyle = color;
  context.lineWidth = width;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();

  for (const [index, [x, y]] of points.entries()) {
    if (index === 0) {
      context.moveTo(x, y);
    } else {
      context.lineTo(x, y);
    }
  }

  context.stroke();
};

const shape = (context: Context, color: string, points: ReadonlyArray<Joint>): void => {
  context.fillStyle = color;
  context.beginPath();

  for (const [x, y] of points) {
    context.lineTo(x, y);
  }

  context.closePath();
  context.fill();
};

const oval = (
  context: Context,
  color: string,
  x: number,
  y: number,
  radiusX: number,
  radiusY: number,
): void => {
  context.fillStyle = color;
  context.beginPath();
  context.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
  context.fill();
};

const box = (
  context: Context,
  color: string,
  x: number,
  y: number,
  width: number,
  height: number,
): void => {
  context.fillStyle = color;
  context.fillRect(x, y, width, height);
};

const drawLegs = (context: Context, look: Look, build: Build, rig: Rig, hipX: number): void => {
  const hipY = build.hipY + rig.bob;

  for (const [side, foot] of [
    [-1, rig.leftFoot],
    [1, rig.rightFoot],
  ] as const) {
    const hip: Joint = [hipX + side * (build.hips - build.leg / 2 + 1), hipY];
    const footX = CENTER + foot[0];
    const knee: Joint = [(hip[0] + footX) / 2 + side * 1.5, (hipY + foot[1]) / 2 - 1];
    limb(context, [hip, knee, [footX, foot[1] - 5]], build.leg, look.legs);
    oval(context, INK, footX + side * 2, foot[1] - 2, build.leg * 0.75, 4);
  }
};

const drawTorso = (context: Context, look: Look, build: Build, rig: Rig, chestX: number): void => {
  const top = build.shoulderY + rig.bob;
  const bottom = build.hipY + rig.bob + 3;
  const middle = (top + bottom) / 2 + 3;
  context.fillStyle = look.top;
  context.beginPath();
  context.moveTo(chestX - build.shoulders * 0.5, top - 5);
  context.quadraticCurveTo(
    chestX - build.shoulders - 2,
    top - 3,
    chestX - build.shoulders,
    top + 7,
  );
  context.quadraticCurveTo(CENTER - build.waist - 1, middle, CENTER - build.hips, bottom);
  context.lineTo(CENTER + build.hips, bottom);
  context.quadraticCurveTo(CENTER + build.waist + 1, middle, chestX + build.shoulders, top + 7);
  context.quadraticCurveTo(
    chestX + build.shoulders + 2,
    top - 3,
    chestX + build.shoulders * 0.5,
    top - 5,
  );
  context.closePath();
  context.fill();
};

const drawTie = (context: Context, color: string, x: number, top: number, length: number): void => {
  shape(context, color, [
    [x - 3, top - 4],
    [x + 3, top - 4],
    [x + 2, top + 1],
    [x + 5, top + length],
    [x, top + length + 6],
    [x - 5, top + length],
    [x - 2, top + 1],
  ]);
};

const drawOutfit = (
  context: Context,
  kind: EnemyKind,
  look: Look,
  build: Build,
  rig: Rig,
  chestX: number,
): void => {
  const top = build.shoulderY + rig.bob;
  const hipY = build.hipY + rig.bob;

  switch (kind) {
    case "intern":
      box(context, PAPER, chestX - 8, top + 13, 16, 9);
      box(context, look.accent, chestX - 6, top + 15, 9, 2);
      box(context, look.accent, chestX - 6, top + 18, 6, 2);
      limb(
        context,
        [
          [chestX - 7, top - 3],
          [chestX, top + 24],
          [chestX + 7, top - 3],
        ],
        2,
        look.accent,
      );
      box(context, PAPER, chestX - 5, top + 23, 10, 12);
      box(context, RED, chestX - 5, top + 23, 10, 4);
      break;
    case "manager":
      shape(context, PAPER, [
        [chestX - 8, top - 6],
        [chestX + 8, top - 6],
        [chestX, top + 5],
      ]);
      drawTie(context, look.accent, chestX, top, 25);
      box(context, INK, CENTER - build.hips - 3, hipY - 2, build.hips * 2 + 6, 5);
      box(context, GOLD, CENTER - 4, hipY - 2, 8, 5);
      box(context, PERIWINKLE, chestX + 8, top + 13, 8, 2);
      box(context, RED, chestX + 10, top + 9, 2, 5);
      break;
    case "hr":
      shape(context, PAPER, [
        [chestX - 6, top - 6],
        [chestX + 6, top - 6],
        [chestX, top + 17],
      ]);
      limb(
        context,
        [
          [chestX - 7, top - 5],
          [chestX, top + 18],
          [chestX + 7, top - 5],
        ],
        3,
        INK,
      );
      oval(context, look.accent, chestX, top + 2, 3, 3);
      oval(context, look.accent, chestX - 4, top - 1, 2.5, 2.5);
      oval(context, look.accent, chestX + 4, top - 1, 2.5, 2.5);
      shape(context, look.top, [
        [CENTER - build.hips - 1, hipY - 2],
        [CENTER + build.hips + 1, hipY - 2],
        [CENTER + build.hips + 4, hipY + 17],
        [CENTER - build.hips - 4, hipY + 17],
      ]);
      break;
    case "ceo":
      shape(context, PAPER, [
        [chestX - 10, top - 6],
        [chestX + 10, top - 6],
        [chestX, top + 26],
      ]);
      drawTie(context, look.accent, chestX, top, 20);
      shape(context, DUSK, [
        [chestX - 11, top - 6],
        [chestX - 17, top + 9],
        [chestX - 2, top + 30],
        [chestX - 7, top + 6],
      ]);
      shape(context, DUSK, [
        [chestX + 11, top - 6],
        [chestX + 17, top + 9],
        [chestX + 2, top + 30],
        [chestX + 7, top + 6],
      ]);
      oval(context, GOLD, chestX, top + 36, 2, 2);
      box(context, RED, chestX + 15, top + 13, 7, 4);
      break;
  }
};

const heldThing = (context: Context, kind: EnemyKind, look: Look, x: number, y: number): void => {
  switch (kind) {
    case "intern":
      box(context, SLATE, x - 8, y - 6, 17, 12);
      box(context, AQUA, x - 6, y - 4, 13, 8);
      break;
    case "manager":
      box(context, PAPER, x - 5, y - 7, 10, 11);
      box(context, RED, x - 5, y - 3, 10, 3);
      box(context, UMBER, x - 4, y - 8, 8, 2);
      break;
    case "hr":
      box(context, look.accent, x - 7, y - 11, 14, 18);
      box(context, PAPER, x - 5, y - 8, 10, 13);
      box(context, PERIWINKLE, x - 3, y - 5, 6, 1);
      box(context, PERIWINKLE, x - 3, y - 2, 6, 1);
      break;
    case "ceo":
      box(context, UMBER, x - 9, y + 1, 19, 14);
      box(context, GOLD, x - 2, y + 5, 5, 4);
      limb(
        context,
        [
          [x - 4, y + 1],
          [x - 4, y - 2],
          [x + 4, y - 2],
          [x + 4, y + 1],
        ],
        2,
        UMBER,
      );
      break;
  }
};

const drawArms = (
  context: Context,
  kind: EnemyKind,
  look: Look,
  build: Build,
  rig: Rig,
  chestX: number,
): void => {
  const top = build.shoulderY + rig.bob + 3;

  for (const [side, elbow, hand] of [
    [-1, rig.leftElbow, rig.leftHand],
    [1, rig.rightElbow, rig.rightHand],
  ] as const) {
    const shoulder: Joint = [chestX + side * (build.shoulders - build.arm / 2 + 2), top];
    const bend: Joint = [chestX + elbow[0], top + elbow[1]];
    const end: Joint = [chestX + hand[0], top + hand[1]];
    limb(context, [shoulder, bend, end], build.arm + 3, INK);
    limb(context, [shoulder, bend, end], build.arm, look.top);
    oval(context, look.skin, end[0], end[1], build.arm * 0.62, build.arm * 0.62);

    if (side === 1) {
      heldThing(context, kind, look, end[0], end[1]);
    }
  }
};

const drawHair = (context: Context, look: Look, x: number, y: number, size: number): void => {
  switch (look.cut) {
    case "short":
      oval(context, look.hair, x, y - size * 0.62, size * 1.02, size * 0.62);
      box(context, look.hair, x - size, y - size * 0.6, 3, size * 0.7);
      box(context, look.hair, x + size - 3, y - size * 0.6, 3, size * 0.7);
      break;
    case "curly":
      for (const [offsetX, offsetY] of [
        [-0.85, -0.35],
        [-0.55, -0.85],
        [0, -1.05],
        [0.55, -0.85],
        [0.85, -0.35],
      ] as const) {
        oval(context, look.hair, x + offsetX * size, y + offsetY * size, size * 0.45, size * 0.42);
      }

      break;
    case "long":
      oval(context, look.hair, x, y - size * 0.6, size * 1.1, size * 0.68);
      box(context, look.hair, x - size * 1.12, y - size * 0.6, 5, size * 2.1);
      box(context, look.hair, x + size * 1.12 - 5, y - size * 0.6, 5, size * 2.1);
      break;
    case "bun":
      oval(context, look.hair, x, y - size * 1.5, size * 0.55, size * 0.5);
      oval(context, look.hair, x, y - size * 0.65, size * 1.05, size * 0.62);
      break;
    case "bald":
      box(context, look.hair, x - size - 1, y - 4, 4, 8);
      box(context, look.hair, x + size - 3, y - 4, 4, 8);
      limb(
        context,
        [
          [x - size * 0.6, y - size * 0.95],
          [x + size * 0.5, y - size * 1.02],
        ],
        2,
        look.hair,
      );
      break;
    case "slick":
      shape(context, look.hair, [
        [x - size - 1, y - 1],
        [x - size, y - size],
        [x + size * 0.5, y - size * 1.4],
        [x + size + 1, y - size * 0.6],
        [x + size + 1, y - 1],
        [x + size * 0.6, y - size * 0.55],
        [x - size * 0.7, y - size * 0.5],
      ]);
      break;
    case "cap":
      oval(context, look.accent, x, y - size * 0.62, size * 1.05, size * 0.6);
      box(context, look.accent, x - size * 1.5, y - size * 0.5, size * 1.8, 3);
      box(context, look.hair, x + size - 4, y - size * 0.4, 4, 7);
      break;
  }
};

const drawFace = (
  context: Context,
  kind: EnemyKind,
  rig: Rig,
  x: number,
  y: number,
  size: number,
): void => {
  const eye = size * 0.42;

  if (rig.face === "dizzy") {
    for (const side of [-1, 1]) {
      const at = x + side * eye;
      limb(
        context,
        [
          [at - 2, y - 3],
          [at + 2, y + 1],
        ],
        2,
        INK,
      );
      limb(
        context,
        [
          [at + 2, y - 3],
          [at - 2, y + 1],
        ],
        2,
        INK,
      );
    }

    limb(
      context,
      [
        [x - 5, y + 6],
        [x - 2, y + 4],
        [x + 2, y + 7],
        [x + 5, y + 5],
      ],
      2,
      INK,
    );

    return;
  }

  if (kind === "ceo") {
    box(context, INK, x - size + 1, y - 4, size * 0.85, 5);
    box(context, INK, x + size * 0.1, y - 4, size * 0.85, 5);
    box(context, INK, x - 2, y - 4, 4, 2);
    box(context, AQUA, x - size + 3, y - 3, 3, 1);
  } else {
    const wide = rig.face === "plain" ? 2.4 : 3.4;
    oval(context, PAPER, x - eye, y - 1, wide + 0.6, wide);
    oval(context, PAPER, x + eye, y - 1, wide + 0.6, wide);
    box(context, INK, x - eye - 1, y - 2, 2, 3);
    box(context, INK, x + eye - 1, y - 2, 2, 3);
  }

  if (kind === "hr") {
    context.strokeStyle = INK;
    context.lineWidth = 1.5;
    context.strokeRect(x - eye - 4, y - 5, 8, 7);
    context.strokeRect(x + eye - 4, y - 5, 8, 7);
  }

  const brow = rig.face === "ouch" ? 2 : -2;

  if (kind !== "hr") {
    limb(
      context,
      [
        [x - eye - 3, y - 6 + brow / 2],
        [x - eye + 3, y - 6 - brow / 2],
      ],
      2,
      INK,
    );
    limb(
      context,
      [
        [x + eye - 3, y - 6 - brow / 2],
        [x + eye + 3, y - 6 + brow / 2],
      ],
      2,
      INK,
    );
  }

  if (rig.face === "plain") {
    box(context, INK, x - 3, y + 6, kind === "manager" ? 8 : 6, 1.5);
  } else {
    oval(context, INK, x, y + 6, 4.5, rig.face === "shout" ? 4 : 3);
    oval(context, RED, x, y + 8, 2.5, 1.5);
  }

  if (kind === "manager") {
    box(context, UMBER, x - 6, y + 2.5, 12, 3);
  }
};

const drawHead = (
  context: Context,
  kind: EnemyKind,
  look: Look,
  build: Build,
  rig: Rig,
  chestX: number,
): void => {
  const x = chestX + rig.lean * 0.8;
  const y = build.headY + rig.bob;
  limb(
    context,
    [
      [chestX, build.shoulderY + rig.bob],
      [x, y + build.head * 0.6],
    ],
    9,
    look.skin,
  );

  if (look.cut === "long") {
    oval(context, look.hair, x, y + 3, build.head * 1.15, build.head * 1.2);
  }

  oval(context, look.skin, x - build.head, y, 3, 4);
  oval(context, look.skin, x + build.head, y, 3, 4);
  oval(context, look.skin, x, y, build.head, build.head * 1.12);

  if (kind === "ceo") {
    box(context, look.skin, x - build.head * 0.8, y + 4, build.head * 1.6, 9);
  }

  drawHair(context, look, x, y, build.head);
  drawFace(context, kind, rig, x, y, build.head);

  if (rig.face === "dizzy") {
    for (let star = 0; star < 3; star += 1) {
      const starX = x + (star - 1) * 15;
      const starY = y - build.head - 8 - (star % 2) * 5;
      box(context, GOLD, starX - 1, starY - 3, 2, 7);
      box(context, GOLD, starX - 3, starY - 1, 7, 2);
    }
  }
};

const TURN: Readonly<Partial<Record<Pose, number>>> = {
  fly0: -0.5,
  fly1: -2.1,
  fly2: -3.6,
  fly3: -5.2,
  dead: -Math.PI / 2,
};

const placePose = (context: Context, pose: Pose): void => {
  const turn = TURN[pose];

  if (turn === undefined) {
    return;
  }

  const size = pose === "dead" ? 0.62 : 0.78;
  context.translate(CENTER, pose === "dead" ? PERSON_HEIGHT - 16 : PERSON_HEIGHT / 2);
  context.rotate(turn);
  context.scale(size, size);
  context.translate(-CENTER, -PERSON_HEIGHT / 2);
};

export const paintPerson =
  (kind: EnemyKind, lookIndex: number, pose: Pose) =>
  (context: Context): void => {
    const look = LOOKBOOK[kind][lookIndex] ?? LOOKBOOK[kind][0];
    const build = BUILDS[kind];
    const rig = rigFor(pose, build);
    const chestX = CENTER + rig.lean;
    context.save();
    placePose(context, pose);
    drawLegs(context, look, build, rig, CENTER);
    drawTorso(context, look, build, rig, chestX);
    drawOutfit(context, kind, look, build, rig, chestX);

    if (pose === "windup" || pose === "strike") {
      drawHead(context, kind, look, build, rig, chestX);
      drawArms(context, kind, look, build, rig, chestX);
    } else {
      drawArms(context, kind, look, build, rig, chestX);
      drawHead(context, kind, look, build, rig, chestX);
    }

    context.restore();
  };
