import { expect, test } from "@playwright/test";

const layouts = [
  { name: "desktop", width: 1440, height: 960 },
  { name: "tablet", width: 820, height: 1050 },
  { name: "mobile", width: 390, height: 844 },
  { name: "narrow mobile", width: 320, height: 760 },
];

for (const layout of layouts) {
  for (const lang of ["ar", "en"]) {
    test(`hero ecosystem works on ${layout.name} in ${lang}`, async ({ page }) => {
      await page.setViewportSize({ width: layout.width, height: layout.height });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript((language) => {
        localStorage.setItem("awexen-lang", language);
        const now = Date.now();
        localStorage.setItem("awexen-optional-consent", JSON.stringify({
          version: 1, accepted: false, savedAt: now, expiresAt: now + 60_000,
        }));
      }, lang);
      await page.goto("/");

      const ecosystem = page.getByRole("group", { name: lang === "ar" ? "المنظومة الرقمية" : "Digital ecosystem" });
      await expect(ecosystem).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator("html")).toHaveAttribute("dir", lang === "ar" ? "rtl" : "ltr");
      const cards = ecosystem.getByRole("button");
      await expect(cards).toHaveCount(6);
      await expect(cards.first()).toHaveAttribute("aria-pressed", "true");
      await expect(cards.first()).toHaveCSS("animation-name", "none");
      await expect(page.locator(".hero-ecosystem-reveal")).toHaveCSS("transform", "none");
      const preview = ecosystem.locator("[aria-live='polite']");
      const firstPreview = await preview.textContent();

      const height = await ecosystem.evaluate((element) => (element as HTMLElement).offsetHeight);
      const ecommerce = ecosystem.getByRole("button", { name: lang === "ar" ? "حلول التجارة الإلكترونية" : "E-Commerce Solutions" });
      await ecommerce.focus();
      await page.keyboard.press("Enter");
      await expect(ecommerce).toHaveAttribute("aria-pressed", "true");
      await expect(preview).not.toHaveText(firstPreview ?? "");
      await expect(preview).toHaveText(lang === "ar" ? "نظرة عامة على المتجر" : "Store overview");

      const workspaces = new Set<string>();
      for (const card of await cards.all()) {
        await card.focus();
        await page.keyboard.press("Enter");
        await expect(card).toHaveAttribute("aria-pressed", "true");
        workspaces.add(await preview.innerText());
        expect(Math.abs(await ecosystem.evaluate((element) => (element as HTMLElement).offsetHeight) - height)).toBeLessThan(2);
      }
      expect(workspaces.size).toBe(6);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(layout.width);
    });
  }
}
