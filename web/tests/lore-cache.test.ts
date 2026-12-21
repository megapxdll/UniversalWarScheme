import { expect, test } from "vitest";
import { getLore, invalidateLore } from "../src/lib/lore";

test("invalidateLore forces the next getLore to rebuild", () => {
  const first = getLore();
  expect(getLore()).toBe(first);
  invalidateLore();
  expect(getLore()).not.toBe(first);
});
