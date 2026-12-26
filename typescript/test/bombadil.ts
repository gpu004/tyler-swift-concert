import { always, next, now } from "@antithesishq/bombadil";
import { actions, extract, getFingerprint, weighted } from "@antithesishq/bombadil/browser";
import { reload } from "@antithesishq/bombadil/browser/defaults/actions";

export {
  noConsoleErrors,
  noHttpErrorCodes,
  noUncaughtExceptions,
  noUnhandledPromiseRejections,
} from "@antithesishq/bombadil/browser/defaults/properties";

const ENTER = 13;
const PAUSE = 80;

const PLAY_KEYS = {
  shift: 16,
  space: 32,
  left: 37,
  right: 39,
  a: 65,
  d: 68,
  e: 69,
  f: 70,
  s: 83,
  w: 87,
};

const canvas = extract((state) => {
  const element = state.document.querySelector("#game");

  if (element === null) {
    return null;
  }

  const { left, top, width, height } = element.getBoundingClientRect();

  return {
    fingerprint: getFingerprint(element),
    point: { x: left + width / 2, y: top + height / 2 },
  };
});

const shown = extract((state) => {
  const element = state.document.querySelector<HTMLCanvasElement>("#game");

  return {
    screen: element?.dataset["screen"] ?? null,
    clock: element?.dataset["clock"] ?? null,
    kills: element?.dataset["kills"] ?? null,
  };
});

const pressPlayKeys = actions(() =>
  Object.values(PLAY_KEYS).map((code) => ({ PressKey: { code } })),
);

const clickGame = actions(() => (canvas.current === null ? [] : [{ Click: canvas.current }]));

export const play = weighted([
  [300, pressPlayKeys],
  [60, { PressKey: { code: ENTER } }],
  [6, { PressKey: { code: PAUSE } }],
  [10, clickGame],
  [1, reload],
]);

export const titleClockIsBeforeTheShow = always(
  now(() => shown.current.screen === "title").implies(
    now(() => /^(6:[3-5]\d|7:[0-5]\d) PM$/u.test(shown.current.clock ?? "")),
  ),
);

export const newGameLastsTwoSeconds = always(
  now(() => shown.current.screen === "title")
    .and(next(() => shown.current.screen !== "title"))
    .implies(next(always(() => shown.current.screen !== "lost").within(2, "seconds"))),
);

export const clockAndKillsFreezeOffTheFloor = always(() => {
  const before = shown.current;
  const stopped = before.screen === "paused" || before.screen === "won" || before.screen === "lost";

  return now(() => stopped).implies(
    next(
      () =>
        shown.current.screen !== before.screen ||
        (shown.current.clock === before.clock && shown.current.kills === before.kills),
    ),
  );
});
