import { expect, test } from "vitest";
import worker from "../src/worker.js";

const env = {
  APP_ENV: "test",
  ASSETS: { fetch: async () => new Response("0123456789", { headers: { "Content-Type": "video/mp4" } }) },
};
const ask = (/** @type {string | undefined} */ range, path = "/videos/a.mp4") =>
  worker.fetch(new Request(`https://example.test${path}`, { headers: range ? { Range: range } : {} }), env);

test("a video says it can be fetched in parts", async () => {
  const response = await ask(undefined);
  expect(response.status).toBe(200);
  expect(response.headers.get("Accept-Ranges")).toBe("bytes");
  expect(await response.text()).toBe("0123456789");
});

for (const [range, body, contentRange] of [
  ["bytes=0-1", "01", "bytes 0-1/10"],
  ["bytes=4-", "456789", "bytes 4-9/10"],
  ["bytes=-3", "789", "bytes 7-9/10"],
  ["bytes=-30", "0123456789", "bytes 0-9/10"],
  ["bytes=8-99", "89", "bytes 8-9/10"],
]) {
  test(`${range} gets just that part`, async () => {
    const response = await ask(range);
    expect(response.status).toBe(206);
    expect(response.headers.get("Content-Range")).toBe(contentRange);
    expect(response.headers.get("Content-Type")).toBe("video/mp4");
    expect(await response.text()).toBe(body);
  });
}

for (const range of ["bytes=10-", "bytes=-0"]) {
  test(`${range} is past the end`, async () => {
    const response = await ask(range);
    expect(response.status).toBe(416);
    expect(response.headers.get("Content-Range")).toBe("bytes */10");
  });
}

test("a range that makes no sense gets the whole file", async () => {
  for (const range of ["bytes=5-2", "bytes=-", "bytes=0-1,3-4", "lines=0-1"]) {
    const response = await ask(range);
    expect(response.status, range).toBe(200);
    expect(await response.text(), range).toBe("0123456789");
  }
});

test("a missing video is still not found", async () => {
  const missing = { ...env, ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } };
  const request = new Request("https://example.test/videos/none.mp4", { headers: { Range: "bytes=0-1" } });
  expect((await worker.fetch(request, missing)).status).toBe(404);
});

test("nothing but videos is served in parts", async () => {
  expect((await ask("bytes=0-1", "/favicon.ico")).status).toBe(200);
});
