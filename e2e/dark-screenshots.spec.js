import { browser, expect } from "@wdio/globals";

describe("screenshots", () => {
  // Chrome briefly goes back to the last theme it emulated, so each theme gets its own session.
  beforeEach(() => browser.reloadSession());

  for (const colorScheme of ["light", "dark"]) {
    it(`match the ${colorScheme} theme, and only that set is downloaded`, async () => {
      await browser.setViewport({ width: 1280, height: 900 });
      await browser.emulate("colorScheme", colorScheme);
      await browser.url("/");
      const downloaded = await browser.execute(() =>
        performance
          .getEntriesByType("resource")
          .map(entry => new URL(entry.name).pathname)
          .filter(path => path.startsWith("/screenshots/")),
      );
      expect(downloaded).toHaveLength(5);
      expect(downloaded.every(path => path.endsWith("-dark.webp") === (colorScheme === "dark"))).toBe(true);
    });
  }
});
