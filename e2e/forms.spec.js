import { $, browser, expect } from "@wdio/globals";

/** Stands in for Engage: no request to it leaves the browser, and each is answered with a redirect back to this site. */
async function engageRedirectsTo(path) {
  const { promise: answered, resolve, reject } = Promise.withResolvers();
  await browser.sessionSubscribe({ events: ["network.beforeRequestSent"] });
  const { intercept } = await browser.networkAddIntercept({
    phases: ["beforeRequestSent"],
    urlPatterns: [{ type: "pattern", protocol: "https", hostname: "engage-api.oneloneraven.com" }],
  });
  const answer = ({ intercepts, request }) => {
    if (!intercepts?.includes(intercept)) return;
    const location = new URL(path, browser.options.baseUrl).href;
    browser
      .networkProvideResponse({
        request: request.request,
        statusCode: 303,
        reasonPhrase: "See Other",
        headers: [{ name: "Location", value: { type: "string", value: location } }],
      })
      .then(() => resolve(`${request.method} ${new URL(request.url).pathname}`), reject);
  };
  browser.on("network.beforeRequestSent", answer);
  return {
    answered,
    stop: async () => {
      browser.off("network.beforeRequestSent", answer);
      await browser.networkRemoveIntercept({ intercept });
    },
  };
}

/**
 * Presses a form's button and waits for the stand-in to answer. ChromeDriver runs one command at a time, so a click or
 * any other command that waits for the page would stop the answer getting through.
 */
async function send(engage, button) {
  await browser.execute(css => void setTimeout(() => document.querySelector(css).click()), button);
  return engage.answered;
}

describe("forms that post to Engage (Chrome and Firefox; Safari can't stand in for it)", () => {
  let engage;

  before(function () {
    if (!browser.isBidi) this.skip();
  });

  afterEach(() => engage?.stop());

  it("sending feedback ends on the thanks page", async () => {
    engage = await engageRedirectsTo("/feedback/thanks/");
    await browser.url("/feedback/");
    await $("#message").setValue("Testing the form");
    expect(await send(engage, '.feedback-form button[type="submit"]')).toBe("POST /v1/submissions");
    await expect(browser).toHaveUrl(expect.stringContaining("/feedback/thanks/"));
  });
});
