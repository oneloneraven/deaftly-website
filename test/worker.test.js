import { expect, test } from "vitest";
import worker from "../src/worker.js";

const BROWSER =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

function recorder() {
  /** @type {unknown[]} */
  const points = [];
  return { points, ANALYTICS: { writeDataPoint: (/** @type {unknown} */ point) => points.push(point) } };
}

const env = { APP_ENV: "test", RELEASE_VERSION: "v1.2.3", ASSETS: { fetch: async () => new Response("asset") } };

test("health reports the environment and release", async () => {
  const response = await worker.fetch(new Request("https://example.test/api/health"), env);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(await response.json()).toEqual({ ok: true, environment: "test", version: "v1.2.3" });
});

test("everything else is served from static assets", async () => {
  const response = await worker.fetch(new Request("https://example.test/"), env);
  expect(await response.text()).toBe("asset");
});

test("the old feedback endpoint is gone: it's served as a static path", async () => {
  const response = await worker.fetch(new Request("https://example.test/api/feedback", { method: "POST" }), env);
  expect(await response.text()).toBe("asset");
});

test("a download is counted, then redirected to that version's APK on GitHub", async () => {
  const { points, ANALYTICS } = recorder();
  const response = await worker.fetch(
    new Request("https://deaftly.com/download/apk/1.2.1", { headers: { "User-Agent": BROWSER } }),
    { ...env, ANALYTICS },
  );
  expect(response.status).toBe(302);
  expect(response.headers.get("Location")).toBe(
    "https://github.com/oneloneraven/deaftly/releases/download/v1.2.1/deaftly-1.2.1.apk",
  );
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(points).toHaveLength(1);
});

test("a malformed version is not found and isn't counted", async () => {
  const { points, ANALYTICS } = recorder();
  for (const path of ["1.2", "1.2.1.4", "..%2F..%2Fevil", "1.2.1/extra", "v1.2.1", "1.2.1%0a"]) {
    const response = await worker.fetch(new Request(`https://deaftly.com/download/apk/${path}`), { ...env, ANALYTICS });
    expect(response.status, path).toBe(404);
  }
  expect(points).toHaveLength(0);
});

test("a bot's download still redirects but isn't counted", async () => {
  const { points, ANALYTICS } = recorder();
  const response = await worker.fetch(
    new Request("https://deaftly.com/download/apk/1.2.1", { headers: { "User-Agent": "Googlebot/2.1" } }),
    { ...env, ANALYTICS },
  );
  expect(response.status).toBe(302);
  expect(points).toHaveLength(0);
});

test("without the Analytics Engine binding (preview, e2e) a download still redirects", async () => {
  const response = await worker.fetch(
    new Request("https://deaftly.com/download/apk/1.2.1", { headers: { "User-Agent": BROWSER } }),
    env,
  );
  expect(response.status).toBe(302);
});

test("only GET and HEAD reach the download route", async () => {
  const { points, ANALYTICS } = recorder();
  const response = await worker.fetch(
    new Request("https://deaftly.com/download/apk/1.2.1", { method: "POST", headers: { "User-Agent": BROWSER } }),
    { ...env, ANALYTICS },
  );
  expect(response.status).toBe(405);
  expect(points).toHaveLength(0);
});
