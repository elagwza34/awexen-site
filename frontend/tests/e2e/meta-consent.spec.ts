import { expect, test } from "@playwright/test";

test("visitors can reject, accept or withdraw and the release gate still blocks Meta", async ({ page }) => {
  const metaRequests: string[] = [];
  await page.route(/https:\/\/(?:connect|www)\.facebook\.(?:net|com)\//, async route => {
    metaRequests.push(route.request().url());
    await route.abort();
  });
  await page.goto("/");
  const settings = page.getByRole("button", { name: "اختيار الخصوصية" });
  const reject = page.getByRole("button", { name: "رفض", exact: true });
  const accept = page.getByRole("button", { name: "موافق", exact: true });
  const accepted = () => page.evaluate(() =>
    JSON.parse(localStorage.getItem("awexen-optional-consent") ?? "null")?.accepted);

  await reject.click();
  expect(await accepted()).toBe(false);
  await settings.click();
  await accept.click();
  expect(await accepted()).toBe(true);
  await settings.click();
  await reject.click();
  expect(await accepted()).toBe(false);
  await page.reload();
  await expect(settings).toBeVisible();
  expect(await accepted()).toBe(false);
  expect(metaRequests).toEqual([]);
});
