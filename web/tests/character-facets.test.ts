import { describe, expect, test } from "vitest";
import { lifeGroup, raceGroup } from "../src/lib/character-facets";

describe("группы для фильтра персонажей", () => {
  test("раса: мутант — подвид человека, титанид отдельно от титанов", () => {
    expect(raceGroup("человек / мутант")).toBe("Человек (мутант)");
    expect(raceGroup("суккуб / первый мутант")).toBe("Человек (мутант)");
    expect(raceGroup("титанид")).toBe("Титанид");
    expect(raceGroup("землянин титанид")).toBe("Титанид");
    expect(raceGroup("потомок титана и человека")).toBe("Титан и потомки титанов");
    expect(raceGroup("тёмный демон")).toBe("Демон");
    expect(raceGroup("человек")).toBe("Человек");
    expect(raceGroup("ортраксианин (Orthraxians)")).toBe("Ортраксианин (Orthraxians)");
    expect(raceGroup("")).toBe("Не указана");
    expect(raceGroup(undefined)).toBe("Не указана");
  });

  test("статус: жив, мёртв или не указано", () => {
    expect(lifeGroup("жива")).toBe("alive");
    expect(lifeGroup("жив, в заключении")).toBe("alive");
    expect(lifeGroup("мёртв")).toBe("dead");
    expect(lifeGroup("мертва")).toBe("dead");
    expect(lifeGroup("новобранец")).toBe("unknown");
    expect(lifeGroup(undefined)).toBe("unknown");
  });
});
