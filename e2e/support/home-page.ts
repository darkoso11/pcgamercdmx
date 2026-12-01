import { expect, Page } from '@playwright/test';

export async function revealHomeSections(page: Page): Promise<void> {
  // Scroll relative to the stable hero, not the placeholder that @defer removes.
  const hero = page.locator('.home-hero');
  await expect(hero).toBeVisible();
  await hero.evaluate(element => window.scrollTo({
    top: window.scrollY + element.getBoundingClientRect().bottom,
    behavior: 'instant',
  }));
  await expect(page.locator('app-products-slider')).toBeVisible();
}
