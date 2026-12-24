import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const headers = readFileSync("static/_headers", "utf8");
const csp = headers.match(/Content-Security-Policy: (.+)/)?.[1] ?? "";

test("every path gets a Content-Security-Policy", () => {
  expect(headers.split("\n")[0]).toBe("/*");
  expect(csp).toBeTruthy();
});

const BEACON = "https://static.cloudflareinsights.com";
const BEACON_REPORTS = "https://cloudflareinsights.com";

test("the policy allows only the site's own origin, plus Cloudflare Web Analytics' beacon", () => {
  for (const directive of [
    "default-src 'self'",
    `script-src 'self' ${BEACON};`,
    `connect-src 'self' ${BEACON_REPORTS};`,
    "style-src 'self'",
    "font-src 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "object-src 'none'",
  ]) {
    expect(csp).toContain(directive);
  }
  const others = csp.replaceAll(BEACON, "").replaceAll(BEACON_REPORTS, "");
  expect(others).not.toMatch(/https?:|'unsafe-inline'|'unsafe-eval'|\*/);
});

test("the policy doesn't upgrade requests, which breaks Safari on a local http server", () => {
  expect(csp).not.toContain("upgrade-insecure-requests");
});

for (const path of ["/feedback/", "/alpha/"]) {
  const block = (headers.split(`\n${path}\n`)[1] ?? "").split("\n\n")[0];
  const formCsp = block.match(/Content-Security-Policy: (.+)/)?.[1] ?? "";

  test(`${path} replaces the site policy rather than adding a second one`, () => {
    expect(block).toMatch(/^\s*! Content-Security-Policy\n/);
  });

  test(`${path} allows only Turnstile, the beacon and posting to Engage beyond the site's own origin`, () => {
    expect(formCsp).toContain(`script-src 'self' https://challenges.cloudflare.com ${BEACON};`);
    expect(formCsp).toContain(`connect-src 'self' ${BEACON_REPORTS};`);
    expect(formCsp).toContain("frame-src https://challenges.cloudflare.com");
    expect(formCsp).toMatch(/form-action ('self' )?https:\/\/engage-api\.oneloneraven\.com;/);
    expect(formCsp).toContain("frame-ancestors 'none'");
    expect(formCsp).not.toMatch(/'unsafe-inline'|'unsafe-eval'|\*/);
  });
}

for (const path of ["/alpha/confirm/", "/alpha/leave/"]) {
  test(`${path} allows only posting to Engage beyond the site's own origin`, () => {
    const block = (headers.split(`\n${path}\n`)[1] ?? "").split("\n\n")[0];
    expect(block).toMatch(/^\s*! Content-Security-Policy\n/);
    expect(block.match(/https:\/\/[^\s;]+/g)).toEqual(["https://engage-api.oneloneraven.com"]);
    expect(block).not.toMatch(/'unsafe-inline'|'unsafe-eval'|\*/);
  });
}

for (const path of ["/alpha/", "/alpha/confirm/", "/alpha/leave/"]) {
  test(`${path} allows the site's own origin as a form target, because Chrome blocks Engage's redirect back without it`, () => {
    const block = (headers.split(`\n${path}\n`)[1] ?? "").split("\n\n")[0];
    expect(block).toContain("form-action 'self' https://engage-api.oneloneraven.com;");
  });
}
