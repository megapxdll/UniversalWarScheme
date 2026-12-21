import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { getLore, getVaultRoot, TYPE_LABELS, type LoreEntity } from "../lore";
import { getChronology } from "../chronology";
import { extractWikiLinks } from "../wiki";
import { nextEpisodeNumber, storyTitle, type StoryEpisode, type StoryOutline, type StoryNode } from "../story";
import { getStoryOutline } from "../story-index";

export type WriterChapter = {
  id: string;
  kind: "period" | "event" | "rule" | "other" | "season" | "episode";
  title: string;
  subtitle?: string;
  sourcePath: string;
  href: string;
  excerpt: string;
  children?: WriterChapter[];
  /** Сезон: номер, следующий свободный номер серии и имя файла (для кнопки «+ Серия»). */
  storyNumber?: number | null;
  nextEpisode?: number;
  noteName?: string;
};

export type WriterIssue = {
  id: string;
  kind: "open" | "mismatch" | "broken-link" | "story";
  title: string;
  detail: string;
  sourcePath?: string;
  relatedPaths: string[];
};

function assertVaultFile(rel: string): { abs: string; rel: string } {
  const vault = path.resolve(getVaultRoot());
  const abs = path.resolve(vault, rel);
  const inside = path.relative(vault, abs);
  if (!inside || inside.startsWith("..") || path.isAbsolute(inside)) {
    throw new Error("Путь вне vault");
  }
  if (!fs.existsSync(abs)) throw new Error("Файл не найден");
  return { abs, rel: inside.replaceAll("\\", "/") };
}

export function readRawNote(sourcePath: string): {
  sourcePath: string;
  title: string;
  type: string;
  frontmatter: string;
  body: string;
  raw: string;
} {
  const { abs, rel } = assertVaultFile(sourcePath);
  const raw = fs.readFileSync(abs, "utf8");
  if (!raw.startsWith("---")) {
    return { sourcePath: rel, title: path.basename(rel, ".md"), type: "other", frontmatter: "", body: raw, raw };
  }
  const end = raw.indexOf("\n---", 3);
  if (end < 0) {
    return { sourcePath: rel, title: path.basename(rel, ".md"), type: "other", frontmatter: "", body: raw, raw };
  }
  const frontmatter = raw.slice(4, end);
  let body = raw.slice(end + 4);
  if (body.startsWith("\r\n")) body = body.slice(2);
  else if (body.startsWith("\n")) body = body.slice(1);
  const parsed = matter(raw);
  const title =
    String((parsed.data as Record<string, unknown>).имя ?? (parsed.data as Record<string, unknown>).название ?? "")
      .trim() ||
    body.match(/^#\s+(.+)$/m)?.[1]?.trim() ||
    path.basename(rel, ".md");
  const type = String((parsed.data as Record<string, unknown>).type ?? "other");
  return { sourcePath: rel, title, type, frontmatter, body, raw };
}

export function saveNoteBody(sourcePath: string, body: string): { sourcePath: string } {
  const { abs, rel } = assertVaultFile(sourcePath);
  const current = fs.readFileSync(abs, "utf8");
  const nextBody = body.replace(/\r\n/g, "\n").replace(/\s+$/g, "") + "\n";
  let next: string;
  if (current.startsWith("---")) {
    const end = current.indexOf("\n---", 3);
    if (end < 0) throw new Error("Сломан frontmatter");
    const fm = current.slice(0, end + 4);
    next = `${fm}\n${nextBody}`;
  } else {
    next = nextBody;
  }
  fs.writeFileSync(abs, next.replace(/\n/g, "\r\n"), "utf8");
  return { sourcePath: rel };
}

function chapterFromEntity(entity: LoreEntity, kind: WriterChapter["kind"]): WriterChapter {
  return {
    id: entity.sourcePath,
    kind,
    title: entity.title,
    subtitle: entity.extra.range || entity.extra.epoch || TYPE_LABELS[entity.type],
    sourcePath: entity.sourcePath,
    href: entity.href,
    excerpt: entity.excerpt.slice(0, 180),
  };
}

function parseOpenIssues(): WriterIssue[] {
  const lore = getLore();
  const doc = lore.entities.find(
    (entity) =>
      entity.type === "rule" &&
      (entity.title.includes("Открытые вопросы") || entity.sourcePath.includes("Открытые вопросы")),
  );
  if (!doc) return [];
  const text = doc.body;
  const issues: WriterIssue[] = [];
  const blocks = text.split(/\n(?=\*\*(?:Q|N)\d+)/);
  for (const block of blocks) {
    const head = block.match(/^\*\*((?:Q|N)\d+[a-z]?)\.\*\*\s*(.+)/);
    if (!head) continue;
    const id = head[1];
    const title = head[2].replace(/~~/g, "").trim();
    const solution = block.match(/Решение:\s*([\s\S]*?)(?=\n\*\*(?:Q|N)\d+|\n### |\n## |\n---|\s*$)/)?.[1]?.trim() ?? "";
    const closed = /\*\*закрыто|\*\*закрыт|снято|карточка создана/i.test(solution) && solution.length > 12;
    if (closed) continue;
    const links = extractWikiLinks(block).map((link) => link.target);
    const relatedPaths = links
      .map((name) => lore.resolve(name)?.sourcePath)
      .filter((value): value is string => Boolean(value));
    issues.push({
      id,
      kind: id.startsWith("N") ? "mismatch" : "open",
      title: `${id}. ${title}`,
      detail: solution || "Решение ещё не записано.",
      sourcePath: doc.sourcePath,
      relatedPaths,
    });
  }
  return issues;
}

function brokenLinksFor(entity: LoreEntity): WriterIssue[] {
  const lore = getLore();
  const issues: WriterIssue[] = [];
  for (const link of entity.wikiLinks) {
    if (lore.resolve(link.target)) continue;
    issues.push({
      id: `broken:${entity.sourcePath}:${link.target}`,
      kind: "broken-link",
      title: `Нет карточки «${link.target}»`,
      detail: `Ссылка из «${entity.title}» никуда не ведёт.`,
      sourcePath: entity.sourcePath,
      relatedPaths: [entity.sourcePath],
    });
  }
  return issues;
}

export function writerOutline() {
  const { eras, unplaced } = getChronology();
  const lore = getLore();
  const openIssues = parseOpenIssues();
  const chapters: WriterChapter[] = eras.map((era) => ({
    ...chapterFromEntity(era.period, "period"),
    children: era.events.map((item) => chapterFromEntity(item.entity, "event")),
  }));

  if (unplaced.length) {
    chapters.push({
      id: "__unplaced__",
      kind: "other",
      title: "События без эпохи",
      sourcePath: "",
      href: "",
      excerpt: "События, у которых ещё не указан период.",
      children: unplaced.map((event) => chapterFromEntity(event, "event")),
    });
  }

  const questionsDoc = lore.entities.find(
    (entity) => entity.type === "rule" && entity.title.includes("Открытые вопросы"),
  );
  if (questionsDoc) {
    chapters.push({
      ...chapterFromEntity(questionsDoc, "rule"),
      title: "Открытые вопросы и нестыковки",
      subtitle: `${openIssues.length} открытых`,
    });
  }

  return {
    chapters,
    issues: openIssues,
    totals: {
      chapters: chapters.reduce((sum, chapter) => sum + 1 + (chapter.children?.length ?? 0), 0),
      openIssues: openIssues.length,
    },
  };
}

export function writerDocument(sourcePath: string) {
  const note = readRawNote(sourcePath);
  const lore = getLore();
  const entity = lore.entities.find((item) => item.sourcePath === note.sourcePath);
  const openIssues = parseOpenIssues().filter(
    (issue) =>
      issue.sourcePath === note.sourcePath ||
      issue.relatedPaths.includes(note.sourcePath) ||
      issue.title.toLowerCase().includes(note.title.toLowerCase()),
  );
  const broken = entity ? brokenLinksFor(entity) : [];
  return {
    ...note,
    typeLabel: entity ? TYPE_LABELS[entity.type] : note.type,
    href: entity?.href,
    issues: [...openIssues, ...broken],
  };
}

function noteStem(sourcePath: string): string {
  return sourcePath.replaceAll("\\", "/").split("/").pop()?.replace(/\.md$/i, "") ?? sourcePath;
}

function storyLeaf(node: StoryNode, kind: WriterChapter["kind"], title: string, subtitle?: string): WriterChapter {
  return {
    id: node.sourcePath,
    kind,
    title,
    subtitle,
    sourcePath: node.sourcePath,
    href: node.href,
    excerpt: "",
  };
}

function episodeChapter(episode: StoryEpisode): WriterChapter {
  const title = storyTitle(episode.node.title);
  return storyLeaf(episode.node, "episode", `${episode.label} · ${title}`, episode.node.extra.epoch);
}

/** Дерево «по рассказу»: сезоны → серии, в конце «Без сезона», если есть серии-сироты. */
export function storyChapters(outline: StoryOutline): WriterChapter[] {
  const chapters: WriterChapter[] = outline.seasons.map((season) => ({
    ...storyLeaf(
      season.node,
      "season",
      `${season.label} · ${storyTitle(season.node.title)}`,
      season.node.extra.epochs,
    ),
    storyNumber: season.number,
    nextEpisode: nextEpisodeNumber(season),
    noteName: noteStem(season.node.sourcePath),
    children: season.episodes.map(episodeChapter),
  }));
  if (outline.orphans.length) {
    chapters.push({
      id: "__no_season__",
      kind: "other",
      title: "Без сезона",
      sourcePath: "",
      href: "",
      excerpt: "Серии, у которых не найден сезон.",
      children: outline.orphans.map(episodeChapter),
    });
  }
  return chapters;
}

export function writerStoryOutline() {
  const outline = getStoryOutline();
  const chapters = storyChapters(outline);
  const issues: WriterIssue[] = outline.warnings.map((warning, index) => ({
    id: `story:${index}:${warning.sourcePath}`,
    kind: "story",
    title: warning.kind === "dup-number" ? "Одинаковый номер серии" : "Сезон не найден",
    detail: warning.message,
    sourcePath: warning.sourcePath,
    relatedPaths: [warning.sourcePath],
  }));
  return {
    chapters,
    issues,
    totals: {
      chapters: chapters.reduce((sum, chapter) => sum + 1 + (chapter.children?.length ?? 0), 0),
      openIssues: issues.length,
    },
  };
}
