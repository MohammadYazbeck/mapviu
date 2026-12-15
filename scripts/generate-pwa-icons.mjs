import { join } from "node:path";
import sharp from "sharp";

const publicDir = join(process.cwd(), "public");
const source = join(publicDir, "Logo 4x4.png");

for (const size of [192, 512]) {
  await sharp(source).resize(size, size).png().toFile(join(publicDir, `pwa-icon-${size}.png`));
}

await sharp(source).resize(180, 180).png().toFile(join(publicDir, "apple-touch-icon.png"));
