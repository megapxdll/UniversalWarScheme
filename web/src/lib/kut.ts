import { getLore, type LoreEntity } from "./lore";
import { splitWikiText, stripWiki } from "./wiki";

/** Стихийные Кут из правила «Категоризация Кут», в его порядке. */
export const KUT_ELEMENTS = ["Огонь", "Вода", "Земля", "Ветер", "Лёд", "Молния", "Свет", "Тьма", "Природа"] as const;

/** Другие написания стихии в карточках (автор, 2026-12-30: древесина и флора — это Природа). */
const ELEMENT_ALIASES: Record<string, string> = { древесина: "Природа", флора: "Природа", природа: "Природа" };

/** Формы Кут на Земле: заметки в 06_Rules/Классы. */
export const KUT_CLASSES = [
  "Элементали",
  "Техноиды",
  "Физоиды",
  "Энерджайзеры",
  "Берсерки",
  "Спидстеры",
  "Маги",
  "Воины",
  "Охотники",
  "Призыватели",
  "Шиноби",
] as const;

const normalize = (text: string) => text.trim().toLowerCase().replaceAll("ё", "е");

/** «свет, тьма» → ["Свет", "Тьма"]; «тёмная энергия» остаётся как есть. Канонические стихии пишутся как в правиле. */
export function splitElements(raw: string | undefined): string[] {
  const plain = stripWiki(raw);
  if (!plain.trim()) return [];
  return plain
    .split(/[,;/]| и /)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const alias = ELEMENT_ALIASES[normalize(part)];
      if (alias) return alias;
      const canonical = KUT_ELEMENTS.find((element) => normalize(element) === normalize(part));
      return canonical ?? part.charAt(0).toUpperCase() + part.slice(1);
    });
}

export function isKutElement(name: string): boolean {
  return (KUT_ELEMENTS as readonly string[]).includes(name);
}

/** Классы, на которые персонаж ссылается в поле «фракция» (так в vault отмечены Маги, Воины и т.п.). */
export function classesOf(character: LoreEntity): LoreEntity[] {
  const lore = getLore();
  const classNames = new Set<string>(KUT_CLASSES.map(normalize));
  return splitWikiText(character.extra.faction ?? "")
    .flatMap((part) => (part.kind === "link" ? [part.target] : []))
    .filter((target) => classNames.has(normalize(target)))
    .map((target) => lore.resolve(target))
    .filter((hit): hit is LoreEntity => Boolean(hit));
}
