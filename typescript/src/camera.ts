import { DASH_SECONDS, FIELD_OF_VIEW, VIEW_HEIGHT, VIEW_WIDTH } from "./config";
import type { Point } from "./levels";
import type { Game } from "./state";

export interface Camera {
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly planeX: number;
  readonly planeY: number;
  readonly projection: number;
  readonly horizon: number;
}

export interface Spot {
  readonly x: number;
  readonly depth: number;
  readonly scale: number;
}

const DASH_WIDEN = 0.16;
const NEAREST = 0.1;

export const cameraFor = (game: Game): Camera => {
  const { player } = game;
  const angle = player.angle + Math.sin(game.time * 70) * game.shake * 0.05;
  const rush = Math.sin((Math.min(1, player.dashTimer / DASH_SECONDS) * Math.PI) / 1.2);
  const plane = Math.tan(FIELD_OF_VIEW / 2) * (1 + rush * DASH_WIDEN);
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  const bob = Math.sin(player.walkPhase) * 1.5;
  const jolt = Math.sin(game.time * 55) * game.shake * 14;

  return {
    x: player.x,
    y: player.y,
    dirX,
    dirY,
    planeX: -dirY * plane,
    planeY: dirX * plane,
    projection: VIEW_WIDTH / 2 / plane,
    horizon: Math.round(VIEW_HEIGHT / 2 + bob + jolt),
  };
};

export const spotFor = (camera: Camera, point: Point): Spot | null => {
  const relativeX = point.x - camera.x;
  const relativeY = point.y - camera.y;
  const depth = relativeX * camera.dirX + relativeY * camera.dirY;

  if (depth <= NEAREST) {
    return null;
  }

  const scale = camera.projection / depth;
  const across = relativeY * camera.dirX - relativeX * camera.dirY;

  return { x: VIEW_WIDTH / 2 + across * scale, depth, scale };
};
