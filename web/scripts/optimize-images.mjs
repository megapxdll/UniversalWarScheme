// Делает сжатую webp-копию для каждого PNG/JPG в public/canon-images, у которого её ещё нет
// (существующие копии не пересоздаются, чтобы сборка в CI шла быстро). Сайт ссылается на webp, а оригиналы не попадают в dist.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const dir = fileURLToPath(new URL("../public/canon-images", import.meta.url));
let made = 0;
for (const name of fs.readdirSync(dir)) {
  const ext = path.extname(name).toLowerCase();
  if (![".png", ".jpg", ".jpeg"].includes(ext)) continue;
  const src = path.join(dir, name);
  const out = path.join(dir, `${name.slice(0, -ext.length)}.webp`);
  if (fs.existsSync(out)) continue;
  await sharp(src).resize({ width: 1400, height: 1400, fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toFile(out);
  made += 1;
}
console.log(`optimize-images: ${made} new webp`);
