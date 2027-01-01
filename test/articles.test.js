import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { page } from "./helpers/build.js";

const articles = JSON.parse(readFileSync("views/_data/articles.json", "utf8"));

/** @param {Element} element */
const text = element => element.textContent?.trim();

test("the help menu has a Help section and an Articles section listing every article", async () => {
  const doc = await page("/help/");
  expect([...doc.querySelectorAll(".help-menu h2")].map(text)).toEqual(["Help", "Articles"]);
  const links = [...doc.querySelectorAll('nav[aria-label="Articles"] a')];
  expect(links.map(link => link.getAttribute("href"))).toEqual(articles.map(article => article.url));
  expect(links.map(text)).toEqual(articles.map(article => article.title));
});

test("each article sits in the help layout and is marked current in the menu", async () => {
  for (const { url } of articles) {
    const doc = await page(url);
    expect(doc.querySelectorAll("h1").length, url).toBe(1);
    expect(doc.querySelector(".help .help__content .article"), url).not.toBeNull();
    expect(doc.querySelector('nav[aria-label="Articles"] a[aria-current="page"]')?.getAttribute("href"), url).toBe(url);
  }
});

test("each article opens with what Articles are", async () => {
  for (const { url } of articles) {
    const intro = (await page(url)).querySelector(".help__content > .articles-intro:first-child");
    expect(intro?.textContent, url).toMatch(/^Get deeper into Deaftly with Articles\./);
  }
});

test("every article's tables can be scrolled by keyboard and are named", async () => {
  for (const { url } of articles) {
    const doc = await page(url);
    for (const table of doc.querySelectorAll("main table")) {
      const region = table.closest(".table-scroll");
      expect(region?.getAttribute("tabindex"), url).toBe("0");
      expect(region?.getAttribute("aria-label"), url).toBeTruthy();
    }
  }
});

test("article copy has no en or em dashes", async () => {
  for (const { url } of articles) {
    const body = (await page(url)).querySelector("main article")?.textContent ?? "";
    expect(body, url).not.toMatch(/[–—]/);
  }
});
