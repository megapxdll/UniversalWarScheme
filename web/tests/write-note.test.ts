import path from "node:path";
import { expect, test } from "vitest";
import { renderNote, resolveNotePath } from "../src/lib/admin/write-note";

test("renderNote season", () => {
  const md = renderNote({ type: "season", title: "Сезон 1 — Тест", fields: { number: 1 } });
  expect(md).toContain("type: season");
  expect(md).toContain("status: draft");
  expect(md).toContain("tags: [season]");
  expect(md).toMatch(/^номер: 1$/m);
  expect(md).toMatch(/^герой: ""$/m);
  expect(md).toMatch(/^эпохи: \[\]$/m);
  expect(md).toContain("# Сезон 1 — Тест");
  for (const heading of ["## О сезоне", "## Чем заканчивается", "## Серии"]) expect(md).toContain(heading);
});

test("renderNote episode", () => {
  const md = renderNote({
    type: "episode",
    title: "С1 Серия 02.5 — А",
    fields: { season: "Сезон 1 — Тест", number: 2.5 },
  });
  expect(md).toContain("type: episode");
  expect(md).toContain("tags: [episode]");
  expect(md).toContain('сезон: "[[Сезон 1 — Тест]]"');
  expect(md).toMatch(/^номер: 2\.5$/m);
  expect(md).toMatch(/^участники: \[\]$/m);
  expect(md).toMatch(/^события: \[\]$/m);
  for (const heading of ["## Кратко", "## Сцены", "## Заметки автора"]) expect(md).toContain(heading);
});

test("resolveNotePath season gets its own folder", () => {
  const p = resolveNotePath({ type: "season", title: "Сезон 1 — Тест", fields: { number: 1 } });
  expect(p.split(path.sep).join("/")).toMatch(/08_Seasons\/Сезон 1 — Тест\/Сезон 1 — Тест\.md$/);
});

test("resolveNotePath episode without known season goes to 08_Seasons root", () => {
  const p = resolveNotePath({ type: "episode", title: "С9 Серия 01 — А", fields: { season: "Нет такого", number: 1 } });
  expect(p.split(path.sep).join("/")).toMatch(/08_Seasons\/С9 Серия 01 — А\.md$/);
});
