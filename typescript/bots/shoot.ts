import { Console, Effect, Schedule, Schema } from "effect";
import { createServer } from "vite";

const [target = "bots/play.html?bot=regular&level=1", folder = "shots", ...steps] =
  Bun.argv.slice(2);

const CHROME = Bun.env["CHROME"] ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const Reply = Schema.fromJsonString(
  Schema.Struct({
    id: Schema.optional(Schema.Number),
    method: Schema.optional(Schema.String),
    params: Schema.optional(Schema.Json),
    result: Schema.optional(
      Schema.Struct({
        data: Schema.optional(Schema.String),
        result: Schema.optional(Schema.Struct({ value: Schema.optional(Schema.Json) })),
      }),
    ),
  }),
);

type Result = NonNullable<(typeof Reply.Type)["result"]>;

const Pages = Schema.Array(
  Schema.Struct({ type: Schema.String, webSocketDebuggerUrl: Schema.String }),
);

const KEY_CODES = new Map([
  ["Enter", 13],
  ["Space", 32],
  ["ShiftLeft", 16],
]);

const openServer = Effect.acquireRelease(
  Effect.promise(async () => {
    const server = await createServer({ server: { port: 0 }, logLevel: "error" });

    return server.listen();
  }),
  (server) => Effect.promise(() => server.close()),
);

const openChrome = (profile: string) =>
  Effect.acquireRelease(
    Effect.sync(() =>
      Bun.spawn(
        [
          CHROME,
          "--headless=new",
          "--remote-debugging-port=0",
          `--user-data-dir=${profile}`,
          "--window-size=960,700",
          "--autoplay-policy=no-user-gesture-required",
          "--mute-audio",
          "about:blank",
        ],
        { stdout: "ignore", stderr: "ignore" },
      ),
    ),
    (chrome) =>
      Effect.promise(async () => {
        chrome.kill();
        await chrome.exited;
      }),
  );

const findPage = (profile: string) =>
  Effect.tryPromise(async () => {
    const portFile = await Bun.file(`${profile}/DevToolsActivePort`).text();
    const listing = await fetch(`http://127.0.0.1:${portFile.split("\n")[0]}/json`);
    const pages = Schema.decodeUnknownSync(Pages)(await listing.json());
    const page = pages.find((entry) => entry.type === "page");

    if (page === undefined) {
      throw new Error("Chrome has no page yet");
    }

    return page.webSocketDebuggerUrl;
  }).pipe(Effect.retry({ schedule: Schedule.spaced("100 millis"), times: 100 }));

const program = Effect.gen(function* () {
  const server = yield* openServer;
  const profile = `${Bun.env["TMPDIR"] ?? "/tmp"}/escape-shoot-${crypto.randomUUID()}`;
  yield* openChrome(profile);
  const socket = new WebSocket(yield* findPage(profile));
  const waiting = new Map<number, (result: Result) => void>();
  const problems: Array<string> = [];
  let nextId = 0;

  socket.addEventListener("message", (event) => {
    const reply = Schema.decodeUnknownSync(Reply)(event.data);

    if (reply.id !== undefined) {
      waiting.get(reply.id)?.(reply.result ?? {});
      waiting.delete(reply.id);
    }

    if (reply.method === "Runtime.exceptionThrown" || reply.method === "Runtime.consoleAPICalled") {
      const report = JSON.stringify(reply.params);

      if (!report.includes("[vite] connect")) {
        problems.push(report.slice(0, 600));
      }
    }
  });

  yield* Effect.callback<void>((resume) => {
    socket.addEventListener("open", () => {
      resume(Effect.void);
    });
  });

  const send = (
    method: string,
    params: Readonly<Record<string, string | number | boolean>> = {},
  ): Effect.Effect<Result> =>
    Effect.callback((resume) => {
      nextId += 1;
      waiting.set(nextId, (result) => {
        resume(Effect.succeed(result));
      });
      socket.send(JSON.stringify({ id: nextId, method, params }));
    });

  const key = (type: "keyDown" | "keyUp", code: string): Effect.Effect<Result> => {
    const letter = code.startsWith("Key") ? code.slice(3) : code;

    return send("Input.dispatchKeyEvent", {
      type,
      code,
      key: code.startsWith("Key") ? letter.toLowerCase() : code,
      windowsVirtualKeyCode: KEY_CODES.get(code) ?? letter.codePointAt(0) ?? 0,
    });
  };

  yield* send("Runtime.enable");
  yield* send("Page.enable");
  yield* send("Page.navigate", { url: `${server.resolvedUrls?.local[0] ?? ""}${target}` });
  yield* Effect.sleep("1200 millis");

  for (const step of steps) {
    const [action = "", value = ""] = step.split("=", 2);

    switch (action) {
      case "wait":
        yield* Effect.sleep(Number(value) * 1000);
        break;
      case "press":
        yield* key("keyDown", value);
        yield* Effect.sleep(40);
        yield* key("keyUp", value);
        break;
      case "down":
        yield* key("keyDown", value);
        break;
      case "up":
        yield* key("keyUp", value);
        break;
      case "shot": {
        const { data = "" } = yield* send("Page.captureScreenshot", { format: "png" });

        yield* Effect.promise(() =>
          Bun.write(`${folder}/${value}.png`, Buffer.from(data, "base64")),
        );

        break;
      }

      case "state": {
        const { result } = yield* send("Runtime.evaluate", {
          expression: "JSON.stringify(document.getElementById('game')?.dataset)",
          returnByValue: true,
        });

        yield* Console.log(result?.value);
        break;
      }

      default:
        problems.push(`Unknown step ${step}`);
    }
  }

  socket.close();
  yield* Console.log(problems.length === 0 ? "no page errors" : problems.join("\n"));

  return problems.length;
});

const failures = await Effect.runPromise(Effect.scoped(program));

process.exit(failures === 0 ? 0 : 1);
