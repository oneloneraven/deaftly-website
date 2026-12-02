import { downloadPoint, isBot } from "./count.js";

const DOWNLOAD = /^\/download\/apk\/(\d{1,4}\.\d{1,4}\.\d{1,4})$/;

/**
 * @typedef {{ writeDataPoint: (point: import("./count.js").DataPoint) => void }} AnalyticsEngine
 * @typedef {{ ASSETS: { fetch: (request: Request) => Promise<Response> }, ANALYTICS?: AnalyticsEngine, APP_ENV: string, RELEASE_VERSION?: string }} Env
 */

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
    return env.ASSETS.fetch(request);
  },
};
