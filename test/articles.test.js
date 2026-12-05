import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { page } from "./helpers/build.js";

const articles = JSON.parse(readFileSync("views/_data/articles.json", "utf8")).map(article => article.url);

test("the articles index links to every article, and every article links back", async () => {
  const hub = await page("/articles/");
  const links = [...hub.querySelectorAll("main .situation-grid a")].map(link => link.getAttribute("href"));
  expect(links).toEqual(articles);
  for (const url of articles) {
    const doc = await page(url);
    expect(doc.querySelectorAll("h1").length, url).toBe(1);
    const back = [...doc.querySelectorAll('main a[href="/articles/"]')].map(link => link.textContent);
    expect(back, url).toEqual(["← Back to articles", "← Back to articles"]);
  }
});

test("the footer links to the articles", async () => {
  const doc = await page("/");
  const link = [...doc.querySelectorAll('footer nav[aria-label="Footer"] a')].find(a => a.textContent === "Articles");
  expect(link?.getAttribute("href")).toBe("/articles/");
});

test("every article's tables can be scrolled by keyboard and are named", async () => {
  for (const url of articles) {
    const doc = await page(url);
    for (const table of doc.querySelectorAll("main table")) {
      const region = table.closest(".table-scroll");
      expect(region?.getAttribute("tabindex"), url).toBe("0");
      expect(region?.getAttribute("aria-label"), url).toBeTruthy();
    }
  }
});

test("article copy has no en or em dashes", async () => {
  for (const url of articles) {
    const text = (await page(url)).querySelector("main article")?.textContent ?? "";
    expect(text, url).not.toMatch(/[–—]/);
  }
});
