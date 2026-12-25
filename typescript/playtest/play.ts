import { Effect, Schedule, Schema } from "effect";
import { COMMAND_HELP } from "./commands";

const ROOT = `${import.meta.dir}/..`;
const SESSION = `${import.meta.dir}/.session`;
const PIDS = `${SESSION}/pids.json`;
const SHOT = `${SESSION}/shot.png`;
const SITE = "http://localhost:5199";
const DEVTOOLS = "http://127.0.0.1:9339";
const VIEWPORT = { width: 960, height: 600, deviceScaleFactor: 1, mobile: false };

const CHROME =
  Bun.env["CHROME"] ??
  (process.platform === "darwin"
    ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    : "google-chrome");

const Pids = Schema.fromJsonString(Schema.Array(Schema.Number));

const Pages = Schema.Array(
  Schema.Struct({ type: Schema.String, webSocketDebuggerUrl: Schema.String }),
);

const Reply = Schema.fromJsonString(
  Schema.Struct({
    id: Schema.optional(Schema.Number),
    error: Schema.optional(Schema.Struct({ message: Schema.String })),
    result: Schema.optional(
      Schema.Struct({
        data: Schema.optional(Schema.String),
        result: Schema.optional(Schema.Struct({ value: Schema.optional(Schema.Json) })),
        exceptionDetails: Schema.optional(Schema.Json),
      }),
    ),
  }),
);

type Result = NonNullable<(typeof Reply.Type)["result"]>;

const print = async (line: string): Promise<void> => {
  await Bun.write(
    Bun.stdout,
    `${line}
`,
  );
};

const launch = (command: ReadonlyArray<string>, log: string): number => {
  const output = Bun.file(`${SESSION}/${log}`);

  const child = Bun.spawn([...command], {
    cwd: ROOT,
    detached: true,
    stdin: "ignore",
    stdout: output,
    stderr: output,
  });

  child.unref();

  return child.pid;
};

const close = async (): Promise<void> => {
  const saved = Bun.file(PIDS);

  if (!(await saved.exists())) {
    return;
  }

  for (const pid of Schema.decodeUnknownSync(Pids)(await saved.text())) {
    try {
      process.kill(-pid);
    } catch {
      continue;
    }
  }

  await saved.delete();
};

const isUp = async (url: string): Promise<boolean> => {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
};

const waitFor = (url: string): Promise<void> =>
  Effect.runPromise(
    Effect.tryPromise(async () => {
      if (!(await isUp(url))) {
        throw new Error(`${url} did not start; see the logs in ${SESSION}`);
      }
    }).pipe(Effect.retry({ schedule: Schedule.spaced("100 millis"), times: 100 })),
  );

const ensureOpen = async (): Promise<void> => {
  if ((await Bun.file(PIDS).exists()) && (await isUp(`${DEVTOOLS}/json`)) && (await isUp(SITE))) {
    return;
  }

  await close();
  await Bun.write(PIDS, "[]");

  const vite = launch(
    [`${ROOT}/node_modules/.bin/vite`, "--port", "5199", "--strictPort"],
    "vite.log",
  );

  const chrome = launch(
    [
      CHROME,
      "--headless=new",
      "--remote-debugging-port=9339",
      `--user-data-dir=${SESSION}/chrome`,
      "--no-first-run",
      "--mute-audio",
      "about:blank",
    ],
    "chrome.log",
  );

  await Bun.write(PIDS, JSON.stringify([vite, chrome]));
  await Promise.all([waitFor(SITE), waitFor(`${DEVTOOLS}/json`)]);
};

const connect = async () => {
  const pages = Schema.decodeUnknownSync(Pages)(await (await fetch(`${DEVTOOLS}/json`)).json());
  const page = pages.find((entry) => entry.type === "page");

  if (page === undefined) {
    throw new Error("Chrome has no open page");
  }

  const socket = new WebSocket(page.webSocketDebuggerUrl);
  const opened = Promise.withResolvers<void>();
  const waiting = new Map<number, PromiseWithResolvers<Result>>();
  let nextId = 0;

  socket.addEventListener("open", () => {
    opened.resolve();
  });

  socket.addEventListener("message", (event) => {
    const { id, error, result } = Schema.decodeUnknownSync(Reply)(event.data);
    const request = waiting.get(id ?? -1);

    if (error === undefined) {
      request?.resolve(result ?? {});
    } else {
      request?.reject(new Error(error.message));
    }
  });

  await opened.promise;

  const send = (method: string, params: Schema.Json): Promise<Result> => {
    const request = Promise.withResolvers<Result>();
    nextId += 1;
    waiting.set(nextId, request);
    socket.send(JSON.stringify({ id: nextId, method, params }));

    return request.promise;
  };

  const evaluate = async (expression: string): Promise<Schema.Json | undefined> => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });

    if (exceptionDetails !== undefined) {
      throw new Error(JSON.stringify(exceptionDetails));
    }

    return result?.value;
  };

  return { send, evaluate, disconnect: () => socket.close() };
};

const play = async (commands: ReadonlyArray<string>): Promise<void> => {
  await ensureOpen();
  const { send, evaluate, disconnect } = await connect();
  await send("Emulation.setDeviceMetricsOverride", VIEWPORT);
  const [first = "", ...rest] = commands;
  const isOpening = first.startsWith("open");
  const isLoaded = (await evaluate("typeof window.playtest")) === "function";

  if (isOpening || !isLoaded) {
    const [, level = "1", fps = "60"] = isOpening ? first.split(/\s+/u) : [];
    await send("Page.navigate", { url: `${SITE}/playtest/index.html?level=${level}&fps=${fps}` });

    await Effect.runPromise(
      Effect.tryPromise(async () => {
        const isReady = await evaluate(
          `location.search === "?level=${level}&fps=${fps}" && typeof window.playtest === "function"`,
        );

        if (isReady !== true) {
          throw new Error("The playtest page did not load");
        }
      }).pipe(Effect.retry({ schedule: Schedule.spaced("50 millis"), times: 200 })),
    );
  }

  const report = await evaluate(`window.playtest(${JSON.stringify(isOpening ? rest : commands)})`);

  const { data = "" } = await send("Page.captureScreenshot", { format: "png" });
  await Bun.write(SHOT, Buffer.from(data, "base64"));
  disconnect();
  await print(
    `${typeof report === "string" ? report : JSON.stringify(report)}\nscreenshot ${SHOT}`,
  );
};

const commands = Bun.argv.slice(2);

if (commands[0] === "close") {
  await close();
} else if (commands[0] === "help") {
  await print(["open <level> [fps]", ...COMMAND_HELP, "close"].join("\n"));
} else {
  await play(commands);
}
