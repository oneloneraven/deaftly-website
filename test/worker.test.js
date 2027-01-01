import { afterEach, expect, test, vi } from "vitest";
import worker from "../src/worker.js";

const BROWSER =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

function recorder() {
  /** @type {unknown[]} */
  const points = [];
  return { points, ANALYTICS: { writeDataPoint: (/** @type {unknown} */ point) => points.push(point) } };
}

afterEach(() => vi.restoreAllMocks());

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

const TOKEN = "0123456789abcdef0123456789abcdef";
const PAGE = "<!doctype html><html><body><main>Hi</main></body></html>";
const html = {
  ...env,
  WEB_ANALYTICS_TOKEN: TOKEN,
  ASSETS: {
    fetch: async () =>
      new Response(PAGE, { headers: { "Content-Type": "text/html", "Content-Length": "55", ETag: '"abc"' } }),
  },
};
const BEACON = `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"${TOKEN}"}'></script>`;

test("pages get the Web Analytics beacon just before </body>", async () => {
  const response = await worker.fetch(new Request("https://deaftly.com/"), html);
  expect(await response.text()).toBe(PAGE.replace("</body>", `${BEACON}</body>`));
  expect(response.headers.get("Content-Length")).toBeNull();
  expect(response.headers.get("ETag")).toBeNull();
});

test("pages whose address carries a tester's token load no analytics", async () => {
  for (const path of ["/alpha/confirm/", "/alpha/leave/"]) {
    const response = await worker.fetch(new Request(`https://deaftly.com${path}`), html);
    expect(await response.text(), path).toBe(PAGE);
  }
});

test("pages don't vary by tracking signals: the site doesn't track anyone, so the signals don't apply", async () => {
  const response = await worker.fetch(
    new Request("https://deaftly.com/", { headers: { "Sec-GPC": "1", DNT: "1" } }),
    html,
  );
  expect(await response.text()).toBe(PAGE.replace("</body>", `${BEACON}</body>`));
  expect(response.headers.get("Vary") ?? "").not.toMatch(/Sec-GPC|DNT/);
});

test("without a token (preview, e2e) pages are served unchanged", async () => {
  const response = await worker.fetch(new Request("https://deaftly.com/"), { ...html, WEB_ANALYTICS_TOKEN: undefined });
  expect(await response.text()).toBe(PAGE);
});

test("a token that isn't 32 hex characters is never written into the page", async () => {
  const response = await worker.fetch(new Request("https://deaftly.com/"), {
    ...html,
    WEB_ANALYTICS_TOKEN: "x'><script>alert(1)</script>",
  });
  expect(await response.text()).toBe(PAGE);
});

test("files that aren't HTML, and responses that aren't 200, pass through untouched", async () => {
  const css = await worker.fetch(new Request("https://deaftly.com/styles/site.css"), {
    ...html,
    ASSETS: { fetch: async () => new Response("body{}", { headers: { "Content-Type": "text/css" } }) },
  });
  expect(await css.text()).toBe("body{}");
  const notModified = await worker.fetch(new Request("https://deaftly.com/"), {
    ...html,
    ASSETS: { fetch: async () => new Response(null, { status: 304, headers: { "Content-Type": "text/html" } }) },
  });
  expect(notModified.status).toBe(304);
});

const CSP = "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; connect-src 'self'";
const withCsp = (/** @type {string} */ policy) => ({
  ...html,
  ASSETS: {
    fetch: async () =>
      new Response(PAGE, {
        headers: { "Content-Type": "text/html", "Content-Security-Policy": policy, ETag: '"abc"' },
      }),
  },
});
const nonceOf = (/** @type {Response} */ response) =>
  response.headers.get("Content-Security-Policy")?.match(/'nonce-([A-Za-z0-9+/=]+)'/)?.[1];

test("each page's script-src gets a fresh nonce, which Cloudflare puts on the scripts it injects", async () => {
  const first = await worker.fetch(new Request("https://deaftly.com/"), withCsp(CSP));
  const second = await worker.fetch(new Request("https://deaftly.com/"), withCsp(CSP));
  const nonce = nonceOf(first);
  expect(nonce).toMatch(/^[A-Za-z0-9+/]{22}==$/);
  expect(nonceOf(second)).not.toBe(nonce);
  expect(first.headers.get("Content-Security-Policy")).toBe(
    `default-src 'self'; script-src 'self' 'nonce-${nonce}' https://static.cloudflareinsights.com; connect-src 'self'`,
  );
});

test("a page's own policy keeps its sources, the feedback page's included", async () => {
  const feedback =
    "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com";
  const response = await worker.fetch(new Request("https://deaftly.com/feedback/"), withCsp(feedback));
  expect(response.headers.get("Content-Security-Policy")).toBe(
    `default-src 'self'; script-src 'self' 'nonce-${nonceOf(response)}' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com`,
  );
});

test("pages carry no validator, so a revalidated page can never keep an old nonce", async () => {
  const response = await worker.fetch(new Request("https://deaftly.com/"), withCsp(CSP));
  expect(response.headers.get("ETag")).toBeNull();
  expect(nonceOf(response)).toBeTruthy();
});

test("a page without a policy isn't given one", async () => {
  const response = await worker.fetch(new Request("https://deaftly.com/"), html);
  expect(response.headers.get("Content-Security-Policy")).toBeNull();
});

test("each request is logged and measured by its route template, never its path", async () => {
  const logged = vi.spyOn(console, "log").mockImplementation(() => {});
  const REQUESTS = { writeDataPoint: vi.fn() };
  for (const path of ["/api/health", "/download/apk/1.2.1", "/help/some-page/?q=secret"]) {
    await worker.fetch(new Request(`https://deaftly.com${path}`, { headers: { "User-Agent": BROWSER } }), {
      ...env,
      REQUESTS,
    });
  }
  const routes = ["/api/health", "/download/apk/:param", "other"];
  const lines = logged.mock.calls.map(([line]) => JSON.parse(line));
  expect(lines.map(line => line.route)).toEqual(routes);
  const points = REQUESTS.writeDataPoint.mock.calls.map(([point]) => point);
  expect(points.map(point => point.blobs[0])).toEqual(routes);
  expect(JSON.stringify([lines, points])).not.toMatch(/1\.2\.1|some-page|secret/);
});

test("an uncaught error is answered with a reference, and its message isn't logged", async () => {
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  const broken = {
    ...env,
    ASSETS: {
      fetch: async () => {
        throw new Error("secret detail");
      },
    },
  };
  const response = await worker.fetch(new Request("https://deaftly.com/"), broken);
  expect(response.status).toBe(500);
  expect(await response.text()).toMatch(/quote this reference: [0-9a-f-]{36}/);
  expect(JSON.stringify(errors.mock.calls)).not.toContain("secret detail");
});
