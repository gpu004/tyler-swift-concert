interface Reply {
  readonly id?: number;
  readonly result?: {
    readonly result?: { readonly value?: unknown };
    readonly exceptionDetails?: unknown;
  };
}

interface Tab {
  readonly type: string;
  readonly webSocketDebuggerUrl: string;
}

export interface Harness {
  readonly evaluate: (expression: string) => Promise<unknown>;
  readonly close: () => void;
}

export const openHarness = async (level: string, clock = "18:30"): Promise<Harness> => {
  const tabs = (await (await fetch("http://127.0.0.1:9339/json")).json()) as ReadonlyArray<Tab>;
  const tab = tabs.find(({ type }) => type === "page");

  if (tab === undefined) {
    throw new Error('Run `bun run play "open 1"` in typescript/ first');
  }

  const socket = new WebSocket(tab.webSocketDebuggerUrl);
  const waiting = new Map<number, (reply: Reply) => void>();
  let nextId = 0;

  await new Promise((resolve) => {
    socket.addEventListener("open", resolve);
  });

  socket.addEventListener("message", ({ data }) => {
    const reply = JSON.parse(String(data)) as Reply;
    waiting.get(reply.id ?? -1)?.(reply);
  });

  const send = (method: string, params: object): Promise<Reply> =>
    new Promise((resolve) => {
      nextId += 1;
      waiting.set(nextId, resolve);
      socket.send(JSON.stringify({ id: nextId, method, params }));
    });

  const evaluate = async (expression: string): Promise<unknown> => {
    const { result } = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });

    if (result?.exceptionDetails !== undefined) {
      throw new Error(JSON.stringify(result.exceptionDetails));
    }

    return result?.result?.value;
  };

  const take = Date.now();
  await send("Page.navigate", {
    url: `http://localhost:5199/playtest/index.html?level=${level}&fps=60&clock=${clock}&take=${take}`,
  });

  while (
    (await evaluate(`location.search.endsWith("${take}") && typeof playtest === "function"`)) !==
    true
  ) {
    await Bun.sleep(100);
  }

  return { evaluate, close: () => socket.close() };
};
