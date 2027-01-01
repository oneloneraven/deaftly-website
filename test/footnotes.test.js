import Eleventy from "@11ty/eleventy";
import { parseHTML } from "linkedom";
import { expect, test } from "vitest";

test("Markdown footnotes link to their note and back again, with names for screen readers", async () => {
  const eleventy = new Eleventy("views", "dist", {
    configPath: ".eleventy.js",
    quietMode: true,
    config: (/** @type {import("@11ty/eleventy").UserConfig} */ config) => {
      config.addTemplate("footnote-sample.md", "A claim.[^source]\n\n[^source]: The source.");
    },
  });
  const pages = /** @type {Array<{ url: string, content: string }>} */ (await eleventy.toJSON());
  const html = pages.find(({ url }) => url === "/footnote-sample/")?.content;
  const { document } = parseHTML(`<body>${html}</body>`);

  const reference = document.querySelector(".footnote-ref a");
  const note = document.querySelector('section[aria-label="Footnotes"] li');
  const back = note?.querySelector("a");
  expect(reference?.textContent).toBe("Footnote [1]");
  expect(reference?.getAttribute("href")).toBe(`#${note?.id}`);
  expect(note?.textContent).toContain("The source.");
  expect(back?.getAttribute("aria-label")).toBe("Back to text");
  expect(back?.getAttribute("href")).toBe(`#${reference?.id}`);
});
