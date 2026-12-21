import { expect, test } from "vitest";
import { buildStoryOutline, type StoryNode } from "../src/lib/story";
import { storyChapters } from "../src/lib/admin/writer";

function node(type: string, title: string, sourcePath: string, extra: Record<string, string | undefined> = {}): StoryNode {
  return { id: `${type}:${title}`, type, title, slug: title, sourcePath, href: `/${title}`, status: "draft", extra };
}
const S1 = "08_Seasons/Сезон 1 — Тест";

function outlineOf(nodes: StoryNode[]) {
  return buildStoryOutline(nodes, (name) => nodes.find((n) => n.title === name));
}

test("storyChapters maps seasons and episodes in story order", () => {
  const nodes = [
    node("season", "Сезон 1 — Тест", `${S1}/Сезон 1 — Тест.md`, { number: "1", epochs: "[[Эпоха X]]" }),
    node("episode", "А", `${S1}/a.md`, { number: "2.5", epoch: "[[Эпоха X]]" }),
    node("episode", "Б", `${S1}/b.md`, { number: "1" }),
  ];
  const chapters = storyChapters(outlineOf(nodes));
  expect(chapters).toHaveLength(1);
  expect(chapters[0].kind).toBe("season");
  expect(chapters[0].title).toBe("Сезон 1 · Тест");
  expect(chapters[0].subtitle).toBe("[[Эпоха X]]");
  expect(chapters[0].storyNumber).toBe(1);
  expect(chapters[0].nextEpisode).toBe(3);
  expect(chapters[0].noteName).toBe("Сезон 1 — Тест");
  expect(chapters[0].children?.map((c) => c.title)).toEqual(["С1 Серия 1 · Б", "С1 Серия 2.5 · А"]);
  expect(chapters[0].children?.[1].kind).toBe("episode");
  expect(chapters[0].children?.[1].subtitle).toBe("[[Эпоха X]]");
});

test("storyChapters adds «Без сезона» only when orphans exist", () => {
  const season = node("season", "Сезон 1 — Тест", `${S1}/Сезон 1 — Тест.md`, { number: "1" });
  expect(storyChapters(outlineOf([season])).map((c) => c.id)).not.toContain("__no_season__");
  const orphan = node("episode", "Сирота", "08_Seasons/x.md");
  const chapters = storyChapters(outlineOf([season, orphan]));
  const last = chapters[chapters.length - 1];
  expect(last.id).toBe("__no_season__");
  expect(last.title).toBe("Без сезона");
  expect(last.children?.map((c) => c.title)).toEqual(["Серия ? · Сирота"]);
});

test("storyChapters drops the number prefix the file name already carries", () => {
  const nodes = [
    node("season", "Сезон 1 — Тест", `${S1}/Сезон 1 — Тест.md`, { number: "1" }),
    node("episode", "С1 Серия 02.5 — А", `${S1}/С1 Серия 02.5 — А.md`, { number: "2.5" }),
  ];
  expect(storyChapters(outlineOf(nodes))[0].children?.[0].title).toBe("С1 Серия 2.5 · А");
});
