import { expect, test } from "vitest";
import { deviceClass, downloadPoint, isBot } from "../src/count.js";

const PHONE =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
const TABLET =
  "Mozilla/5.0 (Linux; Android 13; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const IPAD =
  "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const DESKTOP =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

/**
 * @param {Record<string, string>} headers
 * @param {Record<string, unknown>} [cf]
 */
const request = (headers, cf = { country: "GB" }) =>
  Object.assign(new Request("https://deaftly.com/download/apk/1.2.1?utm=x", { headers }), { cf });

test("device class is phone, tablet, desktop or other", () => {
  expect(deviceClass(PHONE)).toBe("phone");
  expect(deviceClass(TABLET)).toBe("tablet");
  expect(deviceClass(IPAD)).toBe("tablet");
  expect(deviceClass(DESKTOP)).toBe("desktop");
  expect(deviceClass("SomethingElse/1.0")).toBe("other");
});

test("bots, scripts and requests with no user-agent are not counted", () => {
  expect(isBot(request({ "User-Agent": DESKTOP }))).toBe(false);
  expect(isBot(request({}))).toBe(true);
  for (const agent of [
    "Googlebot/2.1",
    "curl/8.5",
    "Wget/1.21",
    "python-requests/2.31",
    "HeadlessChrome/131",
    "Go-http-client/2.0",
  ])
    expect(isBot(request({ "User-Agent": agent }))).toBe(true);
  expect(isBot(request({ "User-Agent": DESKTOP }, { verifiedBotCategory: "Search Engine Crawler" }))).toBe(true);
});

test("a download point holds the version, source page, country and device class, and nothing else", () => {
  const point = downloadPoint(
    request({
      "User-Agent": PHONE,
      Referer: "https://deaftly.com/download/?from=ad#how",
      "CF-Connecting-IP": "203.0.113.9",
    }),
    "1.2.1",
  );
  expect(point).toEqual({ indexes: ["1.2.1"], blobs: ["1.2.1", "/download/", "GB", "phone"], doubles: [1] });
  const serialised = JSON.stringify(point);
  for (const leak of ["203.0.113.9", "Pixel", "Mozilla", "from=ad", "utm"]) expect(serialised).not.toContain(leak);
});

test("the source is direct with no referer, and external for another site, never that site's URL", () => {
  expect(downloadPoint(request({ "User-Agent": DESKTOP }), "1.2.1").blobs[1]).toBe("direct");
  expect(downloadPoint(request({ "User-Agent": DESKTOP, Referer: "https://example.org/a" }), "1.2.1").blobs[1]).toBe(
    "external",
  );
  expect(downloadPoint(request({ "User-Agent": DESKTOP, Referer: "not a url" }), "1.2.1").blobs[1]).toBe("direct");
});

test("an unknown country is recorded as unknown", () => {
  expect(downloadPoint(request({ "User-Agent": DESKTOP }, {}), "1.2.1").blobs[2]).toBe("unknown");
});
