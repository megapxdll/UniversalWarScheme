import { getLore, type LoreEntity } from "./lore";
import { splitWikiText, stripWiki } from "./wiki";

export type CharacterCardFacets = {
  race: string;
  life: "alive" | "dead" | "unknown";
  factions: string[];
  search: string;
};

export type Option = { value: string; label: string; count: number };

export type CharacterFacetSet = {
  cards: Map<string, CharacterCardFacets>;
  races: Option[];
  factions: Option[];
  lives: Option[];
};

// Группы для фильтра. Мутант — эволюционный подвид человека (автор, 2026-12-30), поэтому группа
// называется «Человек (мутант)» и стоит рядом с людьми. «Потомок титана» и «первородный титан» — к титанам.
// Исходное значение остаётся на карточке.
export const MUTANT = "Человек (мутант)";

export function raceGroup(raw: string | undefined): string {
  const text = stripWiki(raw).toLowerCase();
  if (!text.trim()) return "Не указана";
  if (text.includes("мутант")) return MUTANT;
  if (text.includes("титанид")) return "Титанид";
  if (text.includes("титан")) return "Титан и потомки титанов";
  if (text.includes("демон")) return "Демон";
  if (text.includes("человек")) return "Человек";
  const plain = stripWiki(raw).trim();
  return plain.charAt(0).toUpperCase() + plain.slice(1);
}

export function lifeGroup(raw: string | undefined): CharacterCardFacets["life"] {
  const text = (raw ?? "").toLowerCase().replaceAll("ё", "е");
  if (/^\s*мертв/.test(text)) return "dead";
  if (/^\s*жив/.test(text)) return "alive";
  return "unknown";
}

const LIFE_LABELS: Record<CharacterCardFacets["life"], string> = {
  alive: "Жив",
  dead: "Мёртв",
  unknown: "Не указано",
};

function count(values: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

export function characterFacets(characters: LoreEntity[]): CharacterFacetSet {
  const lore = getLore();
  const cards = new Map<string, CharacterCardFacets>();
  const factionTitles = new Map<string, string>();

  for (const character of characters) {
    const factions = splitWikiText(character.extra.faction ?? "")
      .flatMap((part) => (part.kind === "link" ? [lore.resolve(part.target)] : []))
      .filter((hit): hit is LoreEntity => hit?.type === "faction");
    for (const faction of factions) factionTitles.set(faction.slug, faction.title);
    cards.set(character.id, {
      race: raceGroup(character.extra.race),
      life: lifeGroup(character.extra.lifeStatus),
      factions: [...new Set(factions.map((faction) => faction.slug))],
      search: [character.title, ...character.names, ...character.aliases].join(" ").toLowerCase(),
    });
  }

  const all = [...cards.values()];
  const raceCounts = count(all.map((card) => card.race));
  const races = [...raceCounts]
    .map(([value, n]) => ({ value, label: value, count: n }))
    .sort((a, b) => Number(a.value === "Не указана") - Number(b.value === "Не указана") || b.count - a.count);

  const factionCounts = count(all.flatMap((card) => card.factions));
  const factions = [...factionCounts]
    .map(([value, n]) => ({ value, label: factionTitles.get(value) ?? value, count: n }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "ru"));

  const lifeCounts = count(all.map((card) => card.life));
  const lives = (["alive", "dead", "unknown"] as const)
    .filter((value) => lifeCounts.has(value))
    .map((value) => ({ value, label: LIFE_LABELS[value], count: lifeCounts.get(value) ?? 0 }));

  return { cards, races, factions, lives };
}
