// Порядок рассказа: сезоны и серии. Чистый модуль без Astro и файловой системы.

export type StoryNode = {
  id: string;
  type: string;
  title: string;
  slug: string;
  sourcePath: string;
  href: string;
  status: "draft" | "published";
  extra: Record<string, string | undefined>;
};

export type StoryWarning = { kind: "dup-number" | "missing-season"; message: string; sourcePath: string };
export type StoryEpisode = { node: StoryNode; number: number | null; label: string; season: StorySeason | null };
export type StorySeason = { node: StoryNode; number: number | null; label: string; episodes: StoryEpisode[] };
export type StoryOutline = { seasons: StorySeason[]; orphans: StoryEpisode[]; warnings: StoryWarning[] };

export const STORY_TYPES = ["season", "episode"] as const;

export function parseStoryNumber(value: string | undefined): number | null {
  const text = String(value ?? "").trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  return Number(text);
}

export function storyVisible(env: { dev: boolean; showStory?: string }): boolean {
  if (env.dev) return true;
  return env.showStory === "1" || env.showStory === "true";
}

function fileName(sourcePath: string): string {
  return sourcePath.replaceAll("\\", "/").split("/").pop() ?? sourcePath;
}

function folderOf(sourcePath: string): string {
  const parts = sourcePath.replaceAll("\\", "/").split("/");
  parts.pop();
  return parts.join("/");
}

export function cleanLink(value: string | undefined): string {
  return String(value ?? "")
    .replaceAll("[[", "")
    .replaceAll("]]", "")
    .split("|")[0]
    .split("#")[0]
    .trim();
}

function byNumberThenFile<T extends { number: number | null; node: StoryNode }>(a: T, b: T): number {
  if (a.number !== b.number) {
    if (a.number === null) return 1;
    if (b.number === null) return -1;
    return a.number - b.number;
  }
  return fileName(a.node.sourcePath).localeCompare(fileName(b.node.sourcePath), "ru");
}

function formatNumber(value: number | null): string {
  return value === null ? "?" : String(value);
}

export function buildStoryOutline(
  nodes: StoryNode[],
  resolve: (name: string) => StoryNode | undefined,
): StoryOutline {
  const warnings: StoryWarning[] = [];
  const seasons: StorySeason[] = nodes
    .filter((n) => n.type === "season")
    .map((n) => {
      const number = parseStoryNumber(n.extra.number);
      return { node: n, number, label: `Сезон ${formatNumber(number)}`, episodes: [] };
    })
    .sort(byNumberThenFile);
  const seasonById = new Map(seasons.map((s) => [s.node.id, s]));
  const orphans: StoryEpisode[] = [];

  for (const n of nodes.filter((item) => item.type === "episode")) {
    const number = parseStoryNumber(n.extra.number);
    let season: StorySeason | null = null;
    const link = cleanLink(n.extra.season);
    if (link) {
      const target = resolve(link);
      season = target && target.type === "season" ? (seasonById.get(target.id) ?? null) : null;
      if (!season) {
        warnings.push({
          kind: "missing-season",
          message: `Серия «${n.title}» ссылается на «${link}», но такого сезона нет.`,
          sourcePath: n.sourcePath,
        });
      }
    } else {
      const folder = folderOf(n.sourcePath);
      season = seasons.find((s) => folderOf(s.node.sourcePath) === folder) ?? null;
    }
    const label = season ? `С${formatNumber(season.number)} Серия ${formatNumber(number)}` : `Серия ${formatNumber(number)}`;
    const episode: StoryEpisode = { node: n, number, label, season };
    if (season) season.episodes.push(episode);
    else orphans.push(episode);
  }

  for (const season of seasons) {
    season.episodes.sort(byNumberThenFile);
    const seen = new Map<number, StoryEpisode>();
    for (const episode of season.episodes) {
      if (episode.number === null) continue;
      const first = seen.get(episode.number);
      if (first) {
        warnings.push({
          kind: "dup-number",
          message: `В «${season.node.title}» у серий «${first.node.title}» и «${episode.node.title}» одинаковый номер ${episode.number}.`,
          sourcePath: episode.node.sourcePath,
        });
      } else {
        seen.set(episode.number, episode);
      }
    }
  }
  orphans.sort(byNumberThenFile);

  return { seasons, orphans, warnings };
}

export function episodeNeighbors(
  outline: StoryOutline,
  episodeId: string,
): { prev?: StoryEpisode; next?: StoryEpisode } {
  const all = outline.seasons.flatMap((s) => s.episodes);
  const index = all.findIndex((e) => e.node.id === episodeId);
  if (index < 0) return {};
  return { prev: all[index - 1], next: all[index + 1] };
}

export function nextEpisodeNumber(season: StorySeason): number {
  const numbers = season.episodes.map((e) => e.number).filter((n): n is number => n !== null);
  return numbers.length ? Math.floor(Math.max(...numbers)) + 1 : 1;
}

export function seasonFileName(number: number, title: string): string {
  return `Сезон ${number} — ${title.trim()}`;
}

export function episodeFileName(seasonNumber: number, episodeNumber: number, title: string): string {
  const [whole, fraction] = String(episodeNumber).split(".");
  const padded = whole.padStart(2, "0") + (fraction ? `.${fraction}` : "");
  return `С${seasonNumber} Серия ${padded} — ${title.trim()}`;
}

export function applyStoryVisibility<T extends { id: string; type: string }>(
  entities: T[],
  edges: { source: string; target: string }[],
  visible: boolean,
): { entities: T[]; edges: { source: string; target: string }[] } {
  if (visible) return { entities, edges };
  const hidden = new Set(
    entities.filter((e) => (STORY_TYPES as readonly string[]).includes(e.type)).map((e) => e.id),
  );
  return {
    entities: entities.filter((e) => !hidden.has(e.id)),
    edges: edges.filter((e) => !hidden.has(e.source) && !hidden.has(e.target)),
  };
}

/** «[[А|а]], [[Б]]; В» → ["А", "Б", "В"]. */
export function linkNames(value: string | undefined): string[] {
  return String(value ?? "")
    .split(/[,;]/)
    .map((part) => cleanLink(part))
    .filter(Boolean);
}

/** Серии (в порядке рассказа), у которых `эпоха` или `события` ведут на сущность targetId. */
export function episodesReferencing(
  outline: StoryOutline,
  targetId: string,
  resolve: (name: string) => { id: string } | undefined,
): StoryEpisode[] {
  const all = [...outline.seasons.flatMap((s) => s.episodes), ...outline.orphans];
  return all.filter((episode) =>
    [...linkNames(episode.node.extra.epoch), ...linkNames(episode.node.extra.events)].some(
      (name) => resolve(name)?.id === targetId,
    ),
  );
}

/** Оглавление для lore.json: сезоны по порядку, в каждом серии по порядку. Серии без сезона не входят. */
export function storyExport(outline: StoryOutline) {
  return outline.seasons.map((season) => ({
    slug: season.node.slug,
    title: season.node.title,
    number: season.number,
    label: season.label,
    episodes: season.episodes.map((episode) => ({
      slug: episode.node.slug,
      title: episode.node.title,
      number: episode.number,
      label: episode.label,
      epoch: cleanLink(episode.node.extra.epoch) || undefined,
    })),
  }));
}

/** Разделы оглавления на главной: без истории, когда она скрыта; у серий своего индекса нет. */
export function catalogKeys<K extends string>(keys: K[], visible: boolean): K[] {
  return keys.filter((key) => key !== "episodes" && (visible || key !== "seasons"));
}

/** Типы для фильтров поиска: сезоны и серии — только когда история открыта. */
export function searchTypes<T extends string>(types: T[], visible: boolean): T[] {
  return visible ? types : types.filter((type) => !(STORY_TYPES as readonly string[]).includes(type));
}

/** «С1 Серия 02 — Б» → «Б», «Сезон 1 — Тест» → «Тест»: номер показывает label, а он может устареть в имени файла. */
export function storyTitle(title: string): string {
  const short = title.replace(/^(С\S*\s+Серия|Сезон)\s+\S+\s+—\s+/, "").trim();
  return short || title;
}
