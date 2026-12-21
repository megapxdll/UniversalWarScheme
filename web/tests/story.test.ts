import { describe, expect, test } from "vitest";
import {
  applyStoryVisibility,
  buildStoryOutline,
  episodeFileName,
  episodeNeighbors,
  nextEpisodeNumber,
  parseStoryNumber,
  seasonFileName,
  storyVisible,
  type StoryNode,
} from "../src/lib/story";

function node(type: string, title: string, sourcePath: string, extra: Record<string, string | undefined> = {}): StoryNode {
  return { id: `${type}:${title}`, type, title, slug: title, sourcePath, href: `/${title}`, status: "draft", extra };
}

function resolverFor(nodes: StoryNode[]) {
  return (name: string) => {
    const key = name.trim().toLowerCase();
    return nodes.find(
      (n) => n.title.toLowerCase() === key || n.sourcePath.split("/").pop()!.replace(/\.md$/, "").toLowerCase() === key,
    );
  };
}

function outline(nodes: StoryNode[]) {
  return buildStoryOutline(nodes, resolverFor(nodes));
}

const S1 = "08_Seasons/Сезон 1 — Тест";
const S2 = "08_Seasons/Сезон 2 — Тест";

test("parseStoryNumber", () => {
  expect(parseStoryNumber("1")).toBe(1);
  expect(parseStoryNumber("02")).toBe(2);
  expect(parseStoryNumber("2.5")).toBe(2.5);
  expect(parseStoryNumber("2,5")).toBe(2.5);
  expect(parseStoryNumber("первая")).toBeNull();
  expect(parseStoryNumber(undefined)).toBeNull();
  expect(parseStoryNumber("")).toBeNull();
});

test("storyVisible", () => {
  expect(storyVisible({ dev: true })).toBe(true);
  expect(storyVisible({ dev: false })).toBe(false);
  expect(storyVisible({ dev: false, showStory: "1" })).toBe(true);
  expect(storyVisible({ dev: false, showStory: "true" })).toBe(true);
  expect(storyVisible({ dev: false, showStory: "0" })).toBe(false);
});

describe("buildStoryOutline", () => {
  test("seasons sorted by number, null last, ties by file name", () => {
    const nodes = [
      node("season", "Два", "08_Seasons/Два/Два.md", { number: "2" }),
      node("season", "Без", "08_Seasons/Без/Без.md"),
      node("season", "Б", "08_Seasons/Б/Б.md", { number: "1" }),
      node("season", "А", "08_Seasons/А/А.md", { number: "1" }),
    ];
    expect(outline(nodes).seasons.map((s) => s.node.title)).toEqual(["А", "Б", "Два", "Без"]);
  });

  test("episodes attach by сезон link incl. alias/label", () => {
    const season = node("season", "Сезон 1 — Тест", `${S1}/Сезон 1 — Тест.md`, { number: "1" });
    const ep = node("episode", "Серия А", "08_Seasons/elsewhere/С1 Серия 01 — А.md", {
      number: "1",
      season: "[[Сезон 1 — Тест|первый]]",
    });
    const result = outline([season, ep]);
    expect(result.seasons[0].episodes.map((e) => e.node.id)).toEqual([ep.id]);
    expect(result.seasons[0].episodes[0].season?.node.id).toBe(season.id);
    expect(result.orphans).toEqual([]);
  });

  test("episode without сезон falls back to season in same folder", () => {
    const season = node("season", "Сезон 1 — Тест", `${S1}/Сезон 1 — Тест.md`, { number: "1" });
    const ep = node("episode", "Серия А", `${S1}/С1 Серия 01 — А.md`, { number: "1" });
    expect(outline([season, ep]).seasons[0].episodes).toHaveLength(1);
  });

  test("episode in 08_Seasons root without сезон goes to orphans", () => {
    const season = node("season", "Сезон 1 — Тест", `${S1}/Сезон 1 — Тест.md`, { number: "1" });
    const ep = node("episode", "Серия А", "08_Seasons/С1 Серия 01 — А.md", { number: "1" });
    const result = outline([season, ep]);
    expect(result.seasons[0].episodes).toEqual([]);
    expect(result.orphans.map((e) => e.node.id)).toEqual([ep.id]);
    expect(result.orphans[0].season).toBeNull();
  });

  test("missing-season warning when link does not resolve to a season", () => {
    const other = node("character", "Кто-то", "01_Characters/Кто-то.md");
    const ep1 = node("episode", "Серия А", "08_Seasons/А.md", { season: "[[Нет такого]]" });
    const ep2 = node("episode", "Серия Б", "08_Seasons/Б.md", { season: "[[Кто-то]]" });
    const result = outline([other, ep1, ep2]);
    expect(result.orphans).toHaveLength(2);
    expect(result.warnings.filter((w) => w.kind === "missing-season").map((w) => w.sourcePath).sort()).toEqual([
      "08_Seasons/Б.md",
      "08_Seasons/А.md",
    ].sort());
  });

  test("dup-number warning for two episodes with same number in a season", () => {
    const season = node("season", "Сезон 1 — Тест", `${S1}/Сезон 1 — Тест.md`, { number: "1" });
    const a = node("episode", "Серия А", `${S1}/А.md`, { number: "3" });
    const b = node("episode", "Серия Б", `${S1}/Б.md`, { number: "3" });
    const result = outline([season, a, b]);
    expect(result.warnings.filter((w) => w.kind === "dup-number")).toHaveLength(1);
    expect(result.seasons[0].episodes.map((e) => e.node.title)).toEqual(["Серия А", "Серия Б"]);
  });

  test("fractional episode sorts between neighbours", () => {
    const season = node("season", "Сезон 1 — Тест", `${S1}/Сезон 1 — Тест.md`, { number: "1" });
    const eps = [
      node("episode", "Три", `${S1}/c.md`, { number: "3" }),
      node("episode", "Два с половиной", `${S1}/b.md`, { number: "2,5" }),
      node("episode", "Два", `${S1}/a.md`, { number: "2" }),
    ];
    expect(outline([season, ...eps]).seasons[0].episodes.map((e) => e.node.title)).toEqual([
      "Два",
      "Два с половиной",
      "Три",
    ]);
  });

  test("labels", () => {
    const season = node("season", "Сезон 1 — Тест", `${S1}/Сезон 1 — Тест.md`, { number: "1" });
    const noNum = node("season", "Без", "08_Seasons/Без/Без.md");
    const ep = node("episode", "А", `${S1}/a.md`, { number: "2.5" });
    const result = outline([season, noNum, ep]);
    expect(result.seasons[0].label).toBe("Сезон 1");
    expect(result.seasons[1].label).toBe("Сезон ?");
    expect(result.seasons[0].episodes[0].label).toBe("С1 Серия 2.5");
  });
});

test("episodeNeighbors crosses season boundary", () => {
  const s1 = node("season", "Сезон 1 — Тест", `${S1}/Сезон 1 — Тест.md`, { number: "1" });
  const s2 = node("season", "Сезон 2 — Тест", `${S2}/Сезон 2 — Тест.md`, { number: "2" });
  const a = node("episode", "А", `${S1}/a.md`, { number: "1" });
  const b = node("episode", "Б", `${S1}/b.md`, { number: "2" });
  const c = node("episode", "В", `${S2}/c.md`, { number: "1" });
  const result = outline([s1, s2, a, b, c]);
  expect(episodeNeighbors(result, b.id).next?.node.id).toBe(c.id);
  expect(episodeNeighbors(result, c.id).prev?.node.id).toBe(b.id);
  expect(episodeNeighbors(result, a.id).prev).toBeUndefined();
  expect(episodeNeighbors(result, c.id).next).toBeUndefined();
});

test("nextEpisodeNumber", () => {
  const season = node("season", "Сезон 1 — Тест", `${S1}/Сезон 1 — Тест.md`, { number: "1" });
  expect(nextEpisodeNumber(outline([season]).seasons[0])).toBe(1);
  const eps = [node("episode", "А", `${S1}/a.md`, { number: "1" }), node("episode", "Б", `${S1}/b.md`, { number: "2.5" })];
  expect(nextEpisodeNumber(outline([season, ...eps]).seasons[0])).toBe(3);
});

test("file names", () => {
  expect(seasonFileName(1, "Тест")).toBe("Сезон 1 — Тест");
  expect(episodeFileName(1, 2, "А")).toBe("С1 Серия 02 — А");
  expect(episodeFileName(1, 2.5, "А")).toBe("С1 Серия 02.5 — А");
  expect(episodeFileName(1, 12, "А")).toBe("С1 Серия 12 — А");
});

test("applyStoryVisibility hides season/episode and their edges", () => {
  const entities = [
    { id: "season:s", type: "season" },
    { id: "episode:e", type: "episode" },
    { id: "character:c", type: "character" },
  ];
  const edges = [
    { source: "episode:e", target: "character:c" },
    { source: "character:c", target: "season:s" },
    { source: "character:c", target: "character:c2" },
  ];
  const hidden = applyStoryVisibility(entities, edges, false);
  expect(hidden.entities.map((e) => e.id)).toEqual(["character:c"]);
  expect(hidden.edges).toEqual([{ source: "character:c", target: "character:c2" }]);
  const shown = applyStoryVisibility(entities, edges, true);
  expect(shown.entities).toHaveLength(3);
  expect(shown.edges).toHaveLength(3);
});

describe("episodesReferencing", () => {
  test("finds episodes whose эпоха or события point at the target", async () => {
    const { episodesReferencing } = await import("../src/lib/story");
    const epoch = node("period", "Эпоха X", "03_Periods/Эпоха X.md");
    const event = node("event", "Событие Y", "02_Events/Событие Y.md");
    const season = node("season", "Сезон 1 — Тест", `${S1}/Сезон 1 — Тест.md`, { number: "1" });
    const a = node("episode", "А", `${S1}/a.md`, { number: "1", epoch: "[[Эпоха X|десятая]]" });
    const b = node("episode", "Б", `${S1}/b.md`, { number: "2", events: "[[Событие Y]], [[Эпоха X]]" });
    const c = node("episode", "В", `${S1}/c.md`, { number: "3" });
    const all = [epoch, event, season, a, b, c];
    const resolve = resolverFor(all);
    const result = buildStoryOutline(all, resolve);
    expect(episodesReferencing(result, epoch.id, resolve).map((e) => e.node.id)).toEqual([a.id, b.id]);
    expect(episodesReferencing(result, event.id, resolve).map((e) => e.node.id)).toEqual([b.id]);
    expect(episodesReferencing(result, season.id, resolve)).toEqual([]);
  });

  test("linkNames splits a meta value into clean link targets", async () => {
    const { linkNames } = await import("../src/lib/story");
    expect(linkNames("[[А|а]], [[Б]]; В")).toEqual(["А", "Б", "В"]);
    expect(linkNames(undefined)).toEqual([]);
  });
});

test("storyExport lists seasons with their episodes and skips orphans", async () => {
  const { storyExport } = await import("../src/lib/story");
  const season = node("season", "Сезон 1 — Тест", `${S1}/Сезон 1 — Тест.md`, { number: "1" });
  const a = node("episode", "А", `${S1}/a.md`, { number: "1", epoch: "[[Эпоха X|десятая]]" });
  const orphan = node("episode", "Сирота", "08_Seasons/x.md");
  expect(storyExport(outline([season, a, orphan]))).toEqual([
    {
      slug: "Сезон 1 — Тест",
      title: "Сезон 1 — Тест",
      number: 1,
      label: "Сезон 1",
      episodes: [{ slug: "А", title: "А", number: 1, label: "С1 Серия 1", epoch: "Эпоха X" }],
    },
  ]);
});

describe("final review fixes", () => {
  test("catalogKeys drops story collections when hidden and episodes always (no episodes index)", async () => {
    const { catalogKeys } = await import("../src/lib/story");
    const keys = ["characters", "events", "seasons", "episodes"];
    expect(catalogKeys(keys, false)).toEqual(["characters", "events"]);
    expect(catalogKeys(keys, true)).toEqual(["characters", "events", "seasons"]);
  });

  test("searchTypes drops story types when hidden", async () => {
    const { searchTypes } = await import("../src/lib/story");
    expect(searchTypes(["character", "season", "episode"], false)).toEqual(["character"]);
    expect(searchTypes(["character", "season", "episode"], true)).toEqual(["character", "season", "episode"]);
  });

  test("storyTitle strips the number prefix the note name carries", async () => {
    const { storyTitle } = await import("../src/lib/story");
    expect(storyTitle("С1 Серия 02 — Б")).toBe("Б");
    expect(storyTitle("С1 Серия 02.5 — Б")).toBe("Б");
    expect(storyTitle("Сезон 1 — Тест")).toBe("Тест");
    expect(storyTitle("Просто название")).toBe("Просто название");
    expect(storyTitle("Сезон 1 — ")).toBe("Сезон 1 — ");
  });
});
