import { expect, test } from "@playwright/test";

for (const route of ["/courses", "/courses/example", "/checkout/example", "/learn", "/learn/login", "/instructor"]) {
  test(`${route} resolves to the site's not-found page`, async ({ page }) => {
    await page.goto(route);
    await expect(page.locator("main").getByText("404", { exact: true })).toBeVisible();
  });
}

test("the sign-in link leads to the staff portal", async ({ page }) => {
  await page.goto("/login");
  await expect(page).toHaveURL(/\/awexen$/);
});
