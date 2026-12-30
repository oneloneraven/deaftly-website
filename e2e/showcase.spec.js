import { $, browser, expect } from "@wdio/globals";

const video = () =>
  browser.execute(() => {
    const { paused, ended, currentTime, currentSrc, controls, videoWidth, videoHeight } =
      document.getElementById("showcase-video");
    return {
      paused,
      ended,
      currentTime,
      file: new URL(currentSrc || "about:blank").pathname,
      controls,
      videoWidth,
      videoHeight,
    };
  });
const playing = () =>
  browser.waitUntil(async () => (await video()).currentTime > 0.2, { timeoutMsg: "It never played" });
// Firefox can stall when a page is replaced just as its video changes shape, so the resize happens on a blank one.
const openAt = async (/** @type {{ width: number, height: number }} */ size) => {
  await browser.url("about:blank");
  await browser.setViewport(size);
  await browser.url("/");
};

describe("home page video", () => {
  it("plays once by itself, pauses, and can be played again @safari", async () => {
    await browser.url("/");
    const toggle = $("#showcase-toggle");
    await toggle.scrollIntoView({ block: "center" });
    await playing();
    expect((await video()).controls).toBe(false);
    await expect(toggle).toHaveAttribute("aria-label", "Pause video");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-label", "Play video");
    expect((await video()).paused).toBe(true);

    await browser.execute(() => {
      const element = document.getElementById("showcase-video");
      element.currentTime = element.duration - 0.3;
    });
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-label", "Play again");
    expect((await video()).ended).toBe(true);
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-label", "Pause video");
    expect((await video()).currentTime).toBeLessThan(5);
  });

  for (const [width, height, file] of [
    [375, 812, "/videos/deaftly-vertical.mp4"],
    [1280, 800, "/videos/deaftly-landscape.mp4"],
  ]) {
    it(`shows ${file} at ${width}px wide`, async function () {
      if (!browser.isBidi) this.skip();
      await openAt({ width, height });
      await $("#showcase-toggle").scrollIntoView({ block: "center" });
      await playing();
      expect((await video()).file).toBe(file);
    });
  }

  it("keeps its place when the screen turns to the other shape", async function () {
    if (!browser.isBidi) this.skip();
    await openAt({ width: 375, height: 812 });
    await $("#showcase-toggle").scrollIntoView({ block: "center" });
    await playing();
    await browser.execute(() => {
      document.getElementById("showcase-video").currentTime = 10;
    });
    await browser.setViewport({ width: 1280, height: 800 });
    await browser.waitUntil(async () => {
      const { file, currentTime, paused } = await video();
      return file === "/videos/deaftly-landscape.mp4" && currentTime > 10.2 && !paused;
    });
  });

  it("only starts once the whole video is in view", async function () {
    if (!browser.isBidi) this.skip();
    await openAt({ width: 1280, height: 720 });
    await browser.pause(1500);
    expect((await video()).currentTime).toBe(0);
    await $("#showcase-toggle").scrollIntoView({ block: "center" });
    await playing();
  });

  it("shows its pause button under the mouse until the mouse rests", async function () {
    if (!browser.isBidi) this.skip();
    await openAt({ width: 1280, height: 800 });
    const toggle = $("#showcase-toggle");
    await toggle.scrollIntoView({ block: "center" });
    await playing();
    const opacity = async () => Number((await toggle.$("svg").getCSSProperty("opacity")).value);
    await browser.waitUntil(async () => (await opacity()) === 0, { timeoutMsg: "It covered the playing video" });
    await toggle.moveTo({ xOffset: 100, yOffset: 50 });
    await toggle.moveTo({ xOffset: 120, yOffset: 60 });
    await browser.waitUntil(async () => (await opacity()) === 1, { timeoutMsg: "The mouse didn't show it" });
    await browser.waitUntil(async () => (await opacity()) === 0, { timeoutMsg: "It stayed under a resting mouse" });
  });

  it("waits to be asked when animations are off", async function () {
    if (!browser.isBidi) this.skip();
    await browser.addInitScript(() => {
      const original = window.matchMedia.bind(window);
      window.matchMedia = query =>
        query.includes("prefers-reduced-motion") ? /** @type {MediaQueryList} */ ({ matches: true }) : original(query);
    });
    await browser.url("/");
    const toggle = $("#showcase-toggle");
    await toggle.scrollIntoView({ block: "center" });
    await browser.pause(1500);
    expect((await video()).currentTime).toBe(0);
    await expect(toggle).toHaveAttribute("aria-label", "Play video");
    await toggle.click();
    await playing();
  });

  it("shows only the still and the description when the browser can't play the format", async function () {
    if (!browser.isBidi) this.skip();
    await browser.addInitScript(() => {
      HTMLMediaElement.prototype.canPlayType = () => "";
    });
    await browser.url("/");
    await expect($("#showcase-video")).not.toBeDisplayed();
    await expect($("#showcase-toggle")).not.toBeDisplayed();
    await expect($(".showcase img")).toBeDisplayed();
    await expect($("#showcase-description")).not.toHaveElementClass("visually-hidden");
  });
});
