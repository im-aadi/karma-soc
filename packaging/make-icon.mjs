import { chromium } from "playwright-core";
import { readFileSync, writeFileSync } from "node:fs";
const svg = readFileSync(
  new URL("../karma.svg", import.meta.url),
  "utf8",
).trim();
const browser = await chromium.launch({ channel: "msedge" });
try {
  const page = await browser.newPage();
  const sizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256];
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  const parts = [header];
  let offset = header.length;
  for (const [i, size] of sizes.entries()) {
    const png = await page.evaluate(
      async ({ svg, size }) => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const image = new Image();
        image.src =
          "data:image/svg+xml;charset=utf-8," +
          encodeURIComponent(
            svg.replace("<svg ", '<svg width="512" height="512" '),
          );
        await image.decode();
        const ctx = canvas.getContext("2d");
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(image, 0, 0, size, size);
        return canvas.toDataURL().split(",")[1];
      },
      { svg, size },
    );
    const data = Buffer.from(png, "base64");
    const n = 6 + 16 * i;
    header[n] = header[n + 1] = size % 256;
    header.writeUInt16LE(1, n + 4);
    header.writeUInt16LE(32, n + 6);
    header.writeUInt32LE(data.length, n + 8);
    header.writeUInt32LE(offset, n + 12);
    parts.push(data);
    offset += data.length;
    if (size === 256)
      writeFileSync(new URL("./karma.png", import.meta.url), data);
  }
  writeFileSync(new URL("./karma.ico", import.meta.url), Buffer.concat(parts));
} finally {
  await browser.close();
}
