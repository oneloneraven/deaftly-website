const BOT = /bot|crawl|spider|slurp|preview|monitor|curl|wget|python|go-http|headless|java\/|okhttp|axios|node-fetch/i;

/**
 * @typedef {Request & { cf?: { country?: string, verifiedBotCategory?: string } }} CountedRequest
 * @typedef {{ indexes: string[], blobs: string[], doubles: number[] }} DataPoint
 */

/**
 * A coarse device class from the user-agent; the user-agent itself is never stored.
 * @param {string} agent
 * @returns {"phone" | "tablet" | "desktop" | "other"}
 */
export function deviceClass(agent) {
  if (/iPad|Tablet/i.test(agent) || (/Android/i.test(agent) && !/Mobile/i.test(agent))) return "tablet";
  if (/Mobile|iPhone|Android/i.test(agent)) return "phone";
  if (/Windows NT|Macintosh|X11|CrOS/i.test(agent)) return "desktop";
  return "other";
}

/** @param {CountedRequest} request */
export function isBot(request) {
  const agent = request.headers.get("User-Agent");
  return !agent || BOT.test(agent) || Boolean(request.cf?.verifiedBotCategory);
}

/**
 * The page a download started from: a deaftly.com path, `external` for another site, or `direct`.
 * @param {CountedRequest} request
 */
function sourceOf(request) {
  const referer = request.headers.get("Referer");
  if (!referer || !URL.canParse(referer)) return "direct";
  const from = new URL(referer);
  return from.origin === new URL(request.url).origin ? from.pathname : "external";
}

/**
 * The only data a download records. Built from a fixed field list so nothing else from the request can leak in.
 * @param {CountedRequest} request
 * @param {string} version
 * @returns {DataPoint}
 */
export function downloadPoint(request, version) {
  return {
    indexes: [version],
    blobs: [
      version,
      sourceOf(request),
      request.cf?.country ?? "unknown",
      deviceClass(request.headers.get("User-Agent") ?? ""),
    ],
    doubles: [1],
  };
}
