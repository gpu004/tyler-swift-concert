import { paperCard } from "../../typescript/src/cards";
import { print } from "../../typescript/src/palette";
import { drawConcert } from "../../typescript/src/posters";
import { startPostHog } from "./posthog";

const FIRST_MINUTE = 18 * 60 + 30;
const LAST_MINUTE = 19 * 60 + 59;
const WARNING_MINUTE = 19 * 60 + 45;
const SCREENS_PER_FLOOR = 1.5;
const DOORS_OPEN_BY = 0.24;
const DOORS_CLOSE_FROM = 0.8;
const PAPER_PIXEL = 3;

const find = <T extends Element>(selector: string, parent: ParentNode = document): T => {
  const element = parent.querySelector<T>(selector);

  if (element === null) {
    throw new Error(`Missing ${selector}`);
  }

  return element;
};

const clamp = (value: number): number => Math.min(1, Math.max(0, value));
const ease = (value: number): number => value * value * (3 - 2 * value);

const offscreen = (width: number, height: number): OffscreenCanvasRenderingContext2D => {
  const context = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });

  if (context === null) {
    throw new Error("2D canvas is not available");
  }

  return context;
};

const printPaper = (element: HTMLElement): void => {
  const width = Math.round(element.offsetWidth / PAPER_PIXEL);
  const height = Math.round(element.offsetHeight / PAPER_PIXEL);
  const context = offscreen(width + 6, height + 6);
  paperCard(context, 2, 2, width, height);
  const sheet = document.createElement("canvas");
  sheet.width = width + 6;
  sheet.height = height + 6;
  sheet.getContext("2d")?.drawImage(context.canvas, 0, 0);
  element.style.setProperty("--paper", `url(${sheet.toDataURL()})`);
};

const papers = new ResizeObserver((entries) => {
  for (const { target } of entries) {
    if (target instanceof HTMLElement) {
      printPaper(target);
    }
  }
});

for (const paper of document.querySelectorAll<HTMLElement>(".paper")) {
  papers.observe(paper);
}

const motionButton = find<HTMLButtonElement>("#motion");
const clips = [...document.querySelectorAll<HTMLVideoElement>("video[data-clip]")];
const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
const onScreen = new Set<Element>();
let isPaused = calm.matches;

const load = (clip: HTMLVideoElement): void => {
  const { src } = clip.dataset;

  if (src !== undefined && clip.getAttribute("src") === null) {
    clip.src = src;
  }
};

const isShown = (clip: HTMLVideoElement): boolean => {
  const floor = clip.closest("article");

  return onScreen.has(clip) && (floor === null || !floor.classList.contains("away"));
};

const syncClips = (): void => {
  motionButton.textContent = isPaused ? "Play video" : "Pause video";
  motionButton.setAttribute("aria-pressed", String(isPaused));

  for (const clip of clips) {
    if (isPaused || !isShown(clip)) {
      clip.pause();
    } else {
      load(clip);
      clip.play().catch(() => undefined);
    }
  }
};

const ride = find<HTMLElement>(".ride");
const floors = [...ride.querySelectorAll<HTMLElement>("article")];
const numberSign = find<HTMLElement>(".number", ride);
const clock = find<HTMLElement>(".clock", ride);
const heights = floors.map(({ dataset }) => Number(dataset["number"]) || 1);
let current = -1;

const showFloor = (index: number): void => {
  if (index === current) {
    return;
  }

  current = index;

  for (const [position, floor] of floors.entries()) {
    floor.classList.toggle("away", position !== index);
  }

  const next = floors[index + 1]?.querySelector("video");

  if (next && !isPaused) {
    load(next);
    next.preload = "auto";
  }

  syncClips();
};

const formatMinute = (minute: number): string =>
  `${Math.floor(minute / 60) - 12}:${String(minute % 60).padStart(2, "0")} PM`;

const moveCar = (): void => {
  const travelled = -ride.getBoundingClientRect().top;
  const track = ride.offsetHeight - window.innerHeight;
  const whole = clamp(travelled / track);
  const position = Math.min(floors.length - 0.0001, whole * floors.length);
  const index = Math.floor(position);
  const within = position - index;
  const opening = ease(clamp((within - 0.04) / (DOORS_OPEN_BY - 0.04)));
  const closing = ease(clamp((within - DOORS_CLOSE_FROM) / (0.97 - DOORS_CLOSE_FROM)));
  showFloor(index);
  ride.style.setProperty("--open", String(opening * (1 - closing)));

  const from = heights[index] ?? 1;
  const to = heights[index + 1] ?? from;
  const shown = Math.round(from + (to - from) * clamp((within - 0.9) / 0.1));
  numberSign.textContent = shown <= 1 ? "L" : String(shown);

  const minute = Math.round(FIRST_MINUTE + (LAST_MINUTE - FIRST_MINUTE) * whole);
  clock.textContent = formatMinute(minute);
  clock.classList.toggle("late", minute >= WARNING_MINUTE);
};

let isQueued = false;

const queueMove = (): void => {
  if (isQueued || !ride.classList.contains("moving")) {
    return;
  }

  isQueued = true;
  requestAnimationFrame(() => {
    isQueued = false;
    moveCar();
  });
};

const setRide = (): void => {
  ride.classList.toggle("moving", !calm.matches);

  if (calm.matches) {
    current = -1;

    for (const floor of floors) {
      floor.classList.remove("away");
    }
  } else {
    ride.style.setProperty("--track", `${floors.length * SCREENS_PER_FLOOR * 100 + 100}vh`);
    moveCar();
  }

  syncClips();
};

window.addEventListener("scroll", queueMove, { passive: true });
window.addEventListener("resize", queueMove);

const stage = find<HTMLCanvasElement>("#concert");
const lights = stage.getContext("2d");
const scene = offscreen(480, 300);
let drawnAt = 0;

const playShow = (now: number): void => {
  if (now - drawnAt > 30 || drawnAt === 0) {
    drawnAt = now;
    drawConcert(scene, now);
    const printed = scene.getImageData(0, 0, 480, 300);
    print(new Uint32Array(printed.data.buffer), 480);
    lights?.putImageData(printed, 0, 0);
  }

  if (!isPaused && onScreen.has(stage)) {
    requestAnimationFrame(playShow);
  }
};

const watcher = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    if (isIntersecting) {
      onScreen.add(target);
    } else {
      onScreen.delete(target);
    }

    if (target === stage && isIntersecting) {
      requestAnimationFrame(playShow);
    }
  }

  syncClips();
});

for (const target of [...clips, stage]) {
  watcher.observe(target);
}

motionButton.addEventListener("click", () => {
  isPaused = !isPaused;
  syncClips();

  if (!isPaused) {
    requestAnimationFrame(playShow);
  }
});

calm.addEventListener("change", () => {
  isPaused = calm.matches;
  setRide();
});

window.addEventListener("keydown", (event) => {
  const isOnControl = event.target instanceof Element && event.target.closest("a, button") !== null;

  if (event.key === "Enter" && !event.repeat && !isOnControl) {
    window.location.assign("/play/");
  }
});

setRide();
startPostHog();
