import { openHarness } from "./harness";

const FRAMES_PER_BATCH = 30;
const [level = "1", seconds = "20", out = "film.mkv", clock = "18:30"] = Bun.argv.slice(2);
const { evaluate, close } = await openHarness(level, clock);
await evaluate('playtest(["hold start 1"])');

const encoder = Bun.spawn(
  [
    ...["ffmpeg", "-y", "-loglevel", "error"],
    ...["-f", "rawvideo", "-pix_fmt", "rgba", "-s", "480x300", "-r", "30", "-i", "-"],
    ...["-c:v", "ffv1", "-pix_fmt", "bgr0", out],
  ],
  { stdin: "pipe", stderr: "inherit" },
);

for (let frame = 0; frame < Number(seconds) * 30; frame += FRAMES_PER_BATCH) {
  const batch = await evaluate(`(async () => {
    const small = new OffscreenCanvas(480, 300).getContext("2d", { willReadFrequently: true });
    small.imageSmoothingEnabled = false;
    const film = new Uint8Array(480 * 300 * 4 * ${FRAMES_PER_BATCH});
    for (let index = 0; index < ${FRAMES_PER_BATCH}; index += 1) {
      await playtest(["bot launcher 2"]);
      small.drawImage(document.querySelector("#game"), 0, 0, 480, 300);
      film.set(small.getImageData(0, 0, 480, 300).data, index * 480 * 300 * 4);
    }
    return film.toBase64();
  })()`);
  encoder.stdin.write(Buffer.from(String(batch), "base64"));
  await encoder.stdin.flush();
}

await encoder.stdin.end();
await encoder.exited;
close();
