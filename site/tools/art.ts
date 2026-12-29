import { openHarness } from "./harness";

const { evaluate, close } = await openHarness("1");

const art = (await evaluate(`(async () => {
  const source = await (await fetch("/src/assets.ts")).text();
  const { Effect } = await import(/"([^"]*deps\\/effect\\.js[^"]*)"/.exec(source)[1]);
  const { Assets, assetsLayer } = await import("/src/assets.ts");
  const { brickWall, fill, halftone } = await import("/src/cards.ts");
  const { DUSK, GOLD, INK, MIST, PERIWINKLE, SLATE, print } = await import("/src/palette.ts");
  const assets = await Effect.runPromise(
    Effect.gen(function* () { return yield* Assets; }).pipe(Effect.provide(assetsLayer)),
  );

  const drawing = async (width, height, draw) => {
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d");
    draw(context);
    const image = context.getImageData(0, 0, width, height);
    const alpha = image.data.filter((_, index) => index % 4 === 3);
    print(new Uint32Array(image.data.buffer), width);
    alpha.forEach((value, index) => { image.data[index * 4 + 3] = value > 127 ? 255 : 0; });
    context.putImageData(image, 0, 0);
    const blob = await canvas.convertToBlob({ type: "image/png" });
    return new Uint8Array(await blob.arrayBuffer()).toBase64();
  };

  const canvasOf = ({ width, height, pixels }) => {
    const canvas = new OffscreenCanvas(width, height);
    const image = new ImageData(width, height);
    new Uint32Array(image.data.buffer).set(pixels);
    canvas.getContext("2d").putImageData(image, 0, 0);
    return canvas;
  };

  const door = (mirrored) => (context) => {
    if (mirrored) { context.translate(240, 0); context.scale(-1, 1); }
    const shine = context.createRadialGradient(150, 130, 10, 150, 130, 230);
    shine.addColorStop(0, MIST);
    shine.addColorStop(0.45, PERIWINKLE);
    shine.addColorStop(1, DUSK);
    context.fillStyle = shine;
    context.fillRect(0, 0, 240, 300);
    for (const [x, y, width, height] of [[18, 18, 196, 124], [18, 158, 196, 124]]) {
      fill(context, SLATE, x, y, width, 2);
      fill(context, SLATE, x, y, 2, height);
      fill(context, MIST, x, y + height, width + 2, 2);
      fill(context, MIST, x + width, y, 2, height + 2);
    }
    fill(context, INK, 236, 0, 4, 300);
    fill(context, SLATE, 233, 0, 3, 300);
  };

  const sprite = assets.sprites.get("vinyl");
  return {
    launched: await drawing(236, 244, (context) => {
      halftone(context, GOLD, 118, 140, 88);
      context.drawImage(canvasOf(assets.flying), 12, 0);
    }),
    wall: await drawing(480, 320, (context) => brickWall(context, 480, 320)),
    "door-left": await drawing(240, 300, door(false)),
    "door-right": await drawing(240, 300, door(true)),
    vinyl: await drawing(sprite.width, sprite.height, (context) => {
      context.drawImage(canvasOf(sprite), 0, 0);
    }),
  };
})()`)) as Record<string, string>;

for (const [name, png] of Object.entries(art)) {
  await Bun.write(`${import.meta.dir}/../public/art/${name}.png`, Buffer.from(png, "base64"));
}

close();
