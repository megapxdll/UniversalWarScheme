import type { APIRoute } from "astro";
import { getLore, isStoryVisible } from "../lib/lore";
import { storyExport } from "../lib/story";
import { getStoryOutline } from "../lib/story-index";

export const GET: APIRoute = () => {
  const lore = getLore();
  const payload = {
    generatedAt: new Date().toISOString(),
    entities: lore.entities.map((entity) => ({
      id: entity.id,
      slug: entity.slug,
      type: entity.type,
      title: entity.title,
      status: entity.status,
      href: entity.href,
      story: entity.story,
      excerpt: entity.excerpt,
      aliases: entity.aliases,
      tags: entity.tags,
      abilities: entity.abilities,
      extra: entity.extra,
      wikiLinks: entity.wikiLinks.map((link) => link.target),
      sourcePath: entity.sourcePath,
    })),
    edges: lore.edges,
    // Оглавление рассказа — только когда история открыта (dev или PUBLIC_SHOW_STORY=1).
    ...(isStoryVisible() ? { story: storyExport(getStoryOutline()) } : {}),
  };

  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
    },
  });
};
