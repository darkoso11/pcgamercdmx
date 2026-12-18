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

export async function mockPublishedBanners(page: Page): Promise<void> {
  const promo = {
    title: 'Promoción', description: '', link: '/ensambles', ctaText: 'Ver', badgeText: '',
    active: true,
  };
  const published = {
    heroBanners: [
      { id: 'hero', src: '/assets/img/leon.png', alt: 'PC Gamer CDMX', link: '/', active: true, sortOrder: 1 },
    ],
    banners: [
      { ...promo, id: 'first', imageUrl: '/assets/img/leon.png', sortOrder: 1 },
      { ...promo, id: 'second', imageUrl: '/assets/img/leon-160.webp', sortOrder: 2 },
    ],
  };
  await page.route('**/items/pc_home_banners/1?fields=published', route =>
    route.fulfill({ json: { data: { published } } })
  );
}
