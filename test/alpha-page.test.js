import { expect, test } from "vitest";
import { page } from "./helpers/build.js";

const form = async () => (await page("/alpha/")).querySelector("main form");

test("the form posts a Deaftly sign-up to Engage, with only the fields it needs", async () => {
  const f = await form();
  expect(f?.getAttribute("action")).toBe("https://engage-api.oneloneraven.com/v1/testers");
  expect(f?.getAttribute("method")).toBe("post");
  expect(f?.querySelector('input[name="product"]')?.getAttribute("value")).toBe("deaftly");
  const names = [...(f?.querySelectorAll("[name]") ?? [])].map(el => el.getAttribute("name"));
  expect(names).toEqual(["product", "googleEmail", "contactEmail", "hpx"]);
});

test("only the Google account address is required", async () => {
  const required = [...((await form())?.querySelectorAll("[required]") ?? [])].map(el => el.getAttribute("name"));
  expect(required).toEqual(["googleEmail"]);
});

test("it links to what the privacy page says about testers", async () => {
  expect((await form())?.querySelector('a[href="/privacy/#alpha-testing"]')).not.toBeNull();
  expect((await page("/privacy/")).querySelector("#alpha-testing")).not.toBeNull();
});

for (const action of ["confirm", "leave"]) {
  test(`the ${action} page posts the emailed token to Engage`, async () => {
    const doc = await page(`/alpha/${action}/`);
    const f = doc.querySelector("main form");
    expect(f?.getAttribute("action")).toBe(`https://engage-api.oneloneraven.com/v1/testers/${action}`);
    expect(f?.getAttribute("method")).toBe("post");
    expect(f?.querySelector('input[name="product"]')?.getAttribute("value")).toBe("deaftly");
    expect(f?.querySelector('input[name="token"]')).not.toBeNull();
    expect(f?.hasAttribute("hidden")).toBe(true);
    expect(doc.querySelector("noscript")).not.toBeNull();
  });
}

test("every page Engage sends a tester to exists and stays out of search results", async () => {
  for (const name of ["thanks", "confirm", "confirmed", "leave", "left", "expired"]) {
    const robots = (await page(`/alpha/${name}/`)).querySelector('meta[name="robots"]');
    expect(robots?.getAttribute("content"), name).toBe("noindex");
  }
});
