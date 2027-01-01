import { expect, test } from "vitest";
import { buildSite, page } from "./helpers/build.js";

const text = (/** @type {Element | null} */ element) => element?.textContent?.replace(/\s+/g, " ").trim();

test("every page declares British English and a titled, described head", async () => {
  for (const url of [...(await buildSite()).keys()].filter(url => url.endsWith("/"))) {
    const doc = await page(url);
    expect(doc.documentElement.lang, url).toBe("en-GB");
    expect(doc.title, url).toMatch(/ \| Deaftly$|^Deaftly$/);
    expect(doc.querySelector('meta[name="description"]')?.getAttribute("content"), url).toBeTruthy();
    expect(doc.querySelector('meta[name="viewport"]')?.getAttribute("content"), url).toContain("width=device-width");
  }
});

test("a skip link leads to the main landmark", async () => {
  const doc = await page("/");
  const skip = doc.body.querySelector("a");
  expect(skip?.getAttribute("href")).toBe("#main");
  expect(doc.querySelector("main#main")).not.toBeNull();
});

test("the main navigation lists Tour, Situations and Get the app, in order", async () => {
  const doc = await page("/");
  const links = [...doc.querySelectorAll('header nav[aria-label="Main"] a')].map(text);
  expect(links).toEqual(["Tour", "Situations", "Get the app"]);
});

test("the footer lists every statement page, in order", async () => {
  const doc = await page("/");
  const links = [...doc.querySelectorAll('footer nav[aria-label="Footer"] a')].map(text);
  expect(links).toEqual(["Help", "What's new", "Ethics and sustainability", "Privacy", "Feedback"]);
});

const SOCIALS = [
  ["Instagram", "https://www.instagram.com/deaftly/"],
  ["Threads", "https://www.threads.com/@deaftly"],
  ["Facebook", "https://www.facebook.com/deaftlyapp"],
];

const socialLinks = (/** @type {Document} */ doc, /** @type {string} */ within) =>
  [...doc.querySelectorAll(`${within} a`)].map(link => [text(link), link.getAttribute("href")]);

test("the footer of every page links to Deaftly's social media accounts", async () => {
  const urls = [...(await buildSite()).keys()].filter(url => url.endsWith("/"));
  for (const url of urls) {
    expect(socialLinks(await page(url), 'footer nav[aria-label="Social media"]'), url).toEqual(SOCIALS);
  }
});

test("the confirmed alpha sign-up suggests following Deaftly", async () => {
  const doc = await page("/alpha/confirmed/");
  expect(text(doc.querySelector("main .follow h2"))).toBe("Follow Deaftly");
  expect(socialLinks(doc, "main .follow")).toEqual(SOCIALS);
});

test("pages load fonts and styles from the site itself", async () => {
  const doc = await page("/");
  expect(doc.querySelector('link[rel="stylesheet"]')?.getAttribute("href")).toMatch(/^\/styles\/site\.css\?v=/);
  const preloads = [...doc.querySelectorAll('link[rel="preload"][as="font"]')].map(link => link.getAttribute("href"));
  expect(preloads).toEqual(["/fonts/atkinson-hyperlegible-next.woff2", "/fonts/bricolage-grotesque.woff2"]);
});

test("no page reaches a third party or publishes an email address", async () => {
  for (const [url, html] of await buildSite()) {
    expect(html, url).not.toMatch(/fonts\.googleapis|fonts\.gstatic/);
    expect(html, url).not.toMatch(/mailto:/i);
    // ADR-0005: the feedback and alpha tester pages load Turnstile; no other page loads a third-party script.
    if (!["/feedback/", "/alpha/"].includes(url)) expect(html, url).not.toMatch(/<script[^>]+src="https?:/);
  }
});

test("the footer's copyright notice has the current year", async () => {
  const year = new Date().toLocaleDateString("en-GB", { year: "numeric", timeZone: "Europe/London" });
  const doc = await page("/");
  expect(text(doc.querySelector("footer .site-footer__copyright"))).toBe(`© ${year} One Lone Raven`);
});

test("the home page, tour and every situation end with the same Get Deaftly call to action", async () => {
  const urls = [...(await buildSite()).keys()].filter(
    url => url === "/" || url === "/tour/" || /^\/situations\/.+\/$/.test(url),
  );
  expect(urls.length).toBeGreaterThan(2);
  for (const url of urls) {
    const doc = await page(url);
    const cta = [...doc.querySelectorAll("main > .cta")].at(-1);
    expect(text(cta?.querySelector("h2")), url).toBe("Get Deaftly");
    const links = [...(cta?.querySelectorAll("a") ?? [])];
    expect(links.map(text), url).toEqual(["Download"]);
    expect(links[0].getAttribute("href"), url).toBe("/download/");
    expect(text(cta), url).not.toMatch(/coming soon|Android/i);
  }
});

test("site copy uses no en or em dashes", async () => {
  for (const url of [...(await buildSite()).keys()].filter(url => url.endsWith("/") && !/^\/help\/.+/.test(url))) {
    const doc = await page(url);
    expect(`${doc.title} ${doc.querySelector("main")?.textContent}`, url).not.toMatch(/[–—]/);
  }
});
