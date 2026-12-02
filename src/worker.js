import { downloadPoint, isBot } from "./count.js";

const DOWNLOAD = /^\/download\/apk\/(\d{1,4}\.\d{1,4}\.\d{1,4})$/;

/**
 * @typedef {{ writeDataPoint: (point: import("./count.js").DataPoint) => void }} AnalyticsEngine
 * @typedef {{ ASSETS: { fetch: (request: Request) => Promise<Response> }, ANALYTICS?: AnalyticsEngine, WEB_ANALYTICS_TOKEN?: string, APP_ENV: string, RELEASE_VERSION?: string }} Env
 */

const TOKEN = /^[a-f0-9]{32}$/;

/** @param {Request} request */
const optedOut = request => request.headers.get("Sec-GPC") === "1" || request.headers.get("DNT") === "1";

/** A fresh nonce per page. Cloudflare reads it from the policy and adds it to the scripts it injects (Bot Fight Mode). */
function nonce() {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
}

/**
 * Prepares a page: a nonce in its own policy's script-src, no validators (so a revalidated page never keeps an old
 * nonce), and Cloudflare Web Analytics' beacon unless the browser asks not to be tracked. The beacon is added here
 * rather than by Cloudflare's automatic injection, so the opt-out the privacy page promises is honoured.
 * @param {Request} request
 * @param {Env} env
 * @param {Response} response
 */
async function page(request, env, response) {
  if (response.status !== 200 || !response.headers.get("Content-Type")?.startsWith("text/html")) return response;
  const headers = new Headers(response.headers);
  headers.append("Vary", "Sec-GPC, DNT");
  headers.delete("ETag");
  headers.delete("Last-Modified");
  const policy = headers.get("Content-Security-Policy");
  if (policy)
    headers.set("Content-Security-Policy", policy.replace("script-src 'self'", `script-src 'self' 'nonce-${nonce()}'`));
  const token = env.WEB_ANALYTICS_TOKEN;
  if (!token || !TOKEN.test(token) || optedOut(request)) return new Response(response.body, { status: 200, headers });
  const html = await response.text();
  const at = html.lastIndexOf("</body>");
  if (at === -1) return new Response(html, { status: 200, headers });
  headers.delete("Content-Length");
  const beacon = `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"${token}"}'></script>`;
  return new Response(`${html.slice(0, at)}${beacon}${html.slice(at)}`, { status: 200, headers });
}

/**
 * Counts a download, then sends it to that version's APK on GitHub Releases, which stays the one source of the file.
 * @param {import("./count.js").CountedRequest} request
 * @param {Env} env
 * @param {string} version
 */
function download(request, env, version) {
  if (request.method !== "GET" && request.method !== "HEAD")
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  if (request.method === "GET" && !isBot(request)) env.ANALYTICS?.writeDataPoint(downloadPoint(request, version));
  return new Response(null, {
    status: 302,
    headers: {
      Location: `https://github.com/oneloneraven/deaftly/releases/download/v${version}/deaftly-${version}.apk`,
      "Cache-Control": "no-store",
    },
  });
}

export default {
  /**
   * @param {Request} request
   * @param {Env} env
   * @returns {Promise<Response>}
   */
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/download/apk/")) {
      const version = DOWNLOAD.exec(pathname)?.[1];
      return version ? download(request, env, version) : new Response("Not found", { status: 404 });
    }
    if (pathname === "/api/health") {
      return Response.json(
        { ok: true, environment: env.APP_ENV, version: env.RELEASE_VERSION ?? "unreleased" },
        {
          headers: {
            "Cache-Control": "no-store",
            "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
          },
        },
      );
    }
    return page(request, env, await env.ASSETS.fetch(request));
  },
};
