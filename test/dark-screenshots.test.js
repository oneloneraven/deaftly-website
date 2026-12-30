import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { page } from "./helpers/build.js";

const file = (/** @type {string | null | undefined} */ url) => url?.split("?")[0];

test.each(["/", "/tour/", "/situations/pharmacy/"])("every screenshot on %s has a dark version", async path => {
  const images = [...(await page(path)).querySelectorAll('main img[src^="/screenshots/"]')];
  expect(images.length).toBeGreaterThan(0);
  for (const image of images) {
    const source = image.parentElement?.querySelector("source");
    expect(source?.getAttribute("media")).toBe("(prefers-color-scheme: dark)");
    expect(source?.getAttribute("srcset")).toMatch(/\?v=[0-9a-f]{10}$/);
    expect(file(source?.getAttribute("srcset"))).toBe(file(image.getAttribute("src"))?.replace(".webp", "-dark.webp"));
  }
});

test("releases update both versions of every screenshot", () => {
  const copies = Object.entries(JSON.parse(readFileSync("brand-assets.json", "utf8")).files);
  const light = copies.filter(([from]) => !from.includes("/website-dark-"));
  expect(copies.length).toBe(2 * light.length);
  for (const [from, to] of light)
    expect(copies).toContainEqual([
      from.replace("/website-", "/website-dark-"),
      String(to).replace(".webp", "-dark.webp"),
    ]);
});
