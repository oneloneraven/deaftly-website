import { expect, test } from "vitest";
import { page } from "./helpers/build.js";

const text = async (/** @type {string} */ url) =>
  ((await page(url)).querySelector("main")?.textContent ?? "").replace(/\s+/g, " ");
const SUPPLIERS = [
  /github/i,
  /microsoft/i,
  /cloudflare/i,
  /google(?! play)/i,
  /anthropic/i,
  /claude/i,
  /proton/i,
  /amazon|aws/i,
];

test("the ethics page covers screening, tracking, accessibility, sustainability and access", async () => {
  const body = await text("/ethics/");
  for (const phrase of [
    /BDS/,
    /checked every package/i,
    /no tracking|don't track/i,
    /WCAG 2\.2/,
    /deaf people/i,
    /sustainab/i,
    /democratisation/i,
    /Deaftly is free for individual users/,
    /code is public/i,
  ])
    expect(body).toMatch(phrase);
});

test("no tracking links to the privacy page for the details", async () => {
  const doc = await page("/ethics/");
  const heading = [...doc.querySelectorAll("main h2")].find(h2 => h2.textContent === "No tracking");
  expect(heading?.nextElementSibling?.querySelector('a[href="/privacy/"]')).not.toBeNull();
});

test("the ethics page names no supplier", async () => {
  const body = await text("/ethics/");
  for (const supplier of SUPPLIERS) expect(body).not.toMatch(supplier);
});

test("the privacy page names the controller and how to contact them", async () => {
  const body = await text("/privacy/");
  expect(body).toContain("One Lone Raven");
  expect(body).toContain("support@deaftly.com");
});

test("the privacy page covers the app, Android backup, the site and the feedback form", async () => {
  const body = await text("/privacy/");
  for (const phrase of [
    /on your device/i,
    /Android backup/i,
    /templates/i,
    /chat/i,
    /camera/i,
    /feedback form/i,
    /cookies/i,
    /analytics/i,
    /how long/i,
  ]) {
    expect(body).toMatch(phrase);
  }
});

test("the privacy page names no supplier and makes no blanket network claim", async () => {
  const body = await text("/privacy/");
  for (const supplier of SUPPLIERS) expect(body).not.toMatch(supplier);
  expect(body).not.toMatch(/no internet|never leaves? your phone/i);
});

test("the site says it counts visits and downloads without identifying anyone, and never claims no analytics", async () => {
  const privacy = await text("/privacy/");
  expect(privacy).toMatch(/counts visits to the site and downloads of the app/);
  expect(privacy).toMatch(/doesn't keep your IP address or set anything on your device/);
  expect(privacy).toMatch(/Global Privacy Control signal, we don't count your visit/);
  for (const path of ["/privacy/", "/ethics/"])
    expect(await text(path)).not.toMatch(/no cookies, no analytics|analytics on this site/i);
});
