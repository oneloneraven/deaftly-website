import { $, browser, expect } from "@wdio/globals";

describe("a tester's emailed link", () => {
  for (const action of ["confirm", "leave"]) {
    it(`gives the ${action} form its token, and shows the button`, async () => {
      await browser.url(`/alpha/${action}/#first.token`);
      await expect($("#tester-link button")).toBeDisplayed();
      await expect($('#tester-link input[name="token"]')).toHaveValue("first.token");
    });
  }
});
