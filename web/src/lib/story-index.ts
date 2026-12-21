import { getLore, isStoryVisible } from "./lore";
import { buildStoryOutline, type StoryOutline } from "./story";

const EMPTY: StoryOutline = { seasons: [], orphans: [], warnings: [] };

/** Оглавление рассказа: сезоны → серии. Пустое, если история скрыта. */
export function getStoryOutline(): StoryOutline {
  if (!isStoryVisible()) return EMPTY;
  const lore = getLore();
  return buildStoryOutline(
    lore.entities.filter((entity) => entity.type === "season" || entity.type === "episode"),
    lore.resolve,
  );
}
