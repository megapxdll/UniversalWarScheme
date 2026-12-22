import fs from "node:fs";
import path from "node:path";

// Сжатые копии портретов лежат рядом с оригиналами: name.png → name.webp.
// Сайт отдаёт webp, если он есть, иначе оригинал (например, свежую картинку из админки).
const CANDIDATES = [
  path.resolve(process.cwd(), "public/canon-images"),
  path.resolve(process.cwd(), "web/public/canon-images"),
];

let available: Set<string> | undefined;

function files(): Set<string> {
  if (!available) {
    const dir = CANDIDATES.find((candidate) => fs.existsSync(candidate));
    available = new Set(dir ? fs.readdirSync(dir) : []);
  }
  return available;
}

export function optimizedImageName(name: string): string {
  const stem = name.replace(/\.(png|jpe?g)$/i, "");
  if (stem === name) return name;
  return files().has(`${stem}.webp`) ? `${stem}.webp` : name;
}
