import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { revealHomeSections } from './support/home-page';

for (const width of [1280, 390]) {
  test(`community rotates on reload at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await revealHomeSections(page);
    const cards = page.locator('app-home-community-section h3');
    await expect(cards).toHaveCount(8, { timeout: 15000 });
    const first = await cards.allTextContents();
    await expect(page.locator('app-home-community-section a[target="_blank"]')).toHaveCount(0);
    await expect(page.locator('app-home-events-section')).toHaveCount(0);
    await page.reload();
    await revealHomeSections(page);
    await expect(cards).toHaveCount(8, { timeout: 15000 });
    expect(await cards.allTextContents()).not.toEqual(first);
  });

  test(`events honor saved visibility at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    // Seed once so reloading still verifies the updated visibility setting.
    await page.addInitScript(() => {
      if (localStorage.getItem('pcgamer.home.content') !== null) return;
      localStorage.setItem('pcgamer.home.content', JSON.stringify({
        showUpcomingEvents: true,
        events: [
          { id: 'meeting', day: '12', month: 'DIC', title: 'Encuentro de la comunidad', description: 'Una tarde de gaming, hardware y ensambles en CDMX.', link: '/contacto', ctaText: 'Ver información', active: true },
          { id: 'hidden', day: '15', month: 'DIC', title: 'Evento oculto', active: false },
        ],
      }));
    });
    await page.goto('/');
    await revealHomeSections(page);
    const cards = page.locator('app-home-community-section h3');
    const section = page.locator('app-home-events-section');
    await expect(section).toBeVisible({ timeout: 15000 });
    await expect(section.locator('article')).toHaveCount(1);
    await expect(page.locator('app-home-community-section app-home-events-section')).toHaveCount(0);
    await section.scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).include('app-home-events-section').analyze()).violations).toEqual([]);
    await page.evaluate(() => {
      const data = JSON.parse(localStorage.getItem('pcgamer.home.content')!);
      data.showUpcomingEvents = false;
      localStorage.setItem('pcgamer.home.content', JSON.stringify(data));
    });
    await page.reload();
    await revealHomeSections(page);
    await expect(cards).toHaveCount(8, { timeout: 15000 });
    await expect(section).toHaveCount(0);
  });
}

for (const width of [1280, 390]) {
  test(`event cards support optional images and full-card navigation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await page.evaluate(() => localStorage.setItem('pcgamer.home.content', JSON.stringify({
      showUpcomingEvents: true,
      events: [
        { id: 'image', day: '12', month: 'DIC', title: 'Evento con imagen', description: 'Gaming y comunidad', imageUrl: '/assets/img/gabinetes/HBJNKHGNM.png', link: '/contacto', ctaText: 'Información', active: true },
        { id: 'plain', day: '15', month: 'DIC', title: 'Evento sin imagen', description: 'Una nueva reunión', link: '/contacto', ctaText: '', active: true },
      ],
    })));
    await page.reload();
    await revealHomeSections(page);
    const section = page.locator('app-home-events-section');
    await expect(section.locator('article')).toHaveCount(2, { timeout: 15000 });
    await section.scrollIntoViewIfNeeded();
    await expect(section.locator('img')).toBeVisible();
    await expect.poll(() => section.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await expect(section.locator('article').last().locator('img')).toHaveCount(0);
    expect((await new AxeBuilder({ page }).include('app-home-events-section').analyze()).violations).toEqual([]);
    await section.locator('article').first().click({ position: { x: 10, y: 10 } });
    await expect(page).toHaveURL(/\/contacto$/);
    await page.goBack();
    await revealHomeSections(page);
    const link = page.getByRole('link', { name: 'Evento sin imagen', exact: true });
    await expect(link).toBeVisible({ timeout: 15000 });
    await link.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/contacto$/);
  });
}

test('event banners and sections share visibility and external destinations', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('pcgamer.home.content', JSON.stringify({
    showUpcomingEvents: true,
    events: [{ id: 'public', title: 'Registro de evento', day: '12', month: 'DIC', description: 'Inscripción', link: 'https://example.com/registro', ctaText: 'Registrarme', active: true }],
  })));
  await page.reload();
  await revealHomeSections(page);
  const events = page.locator('app-home-events-section');
  const banners = page.locator('app-banners-slider');
  await expect(events).toBeVisible({ timeout: 15000 });
  await expect(events.locator('a')).toHaveAttribute('href', 'https://example.com/registro');
  await expect(banners.getByRole('link', { name: 'Registrarme' })).toHaveAttribute('href', 'https://example.com/registro');
  await expect(banners.getByRole('heading', { name: 'Registro de evento' })).toBeVisible();
  await expect(banners.locator('img[src*="picsum"]')).toHaveCount(0);
  for (const mode of ['individual', 'global', 'reactivate']) {
    await page.evaluate((mode) => {
      const data = JSON.parse(localStorage.getItem('pcgamer.home.content')!);
      data.showUpcomingEvents = mode !== 'global';
      data.events[0].active = mode !== 'individual';
      localStorage.setItem('pcgamer.home.content', JSON.stringify(data));
    }, mode);
    await page.reload();
    await revealHomeSections(page);
    await expect(page.locator('app-home-community-section h3')).toHaveCount(8, { timeout: 15000 });
    await expect(events).toHaveCount(mode === 'reactivate' ? 1 : 0);
    await expect(banners.getByRole('heading', { name: 'Registro de evento' })).toHaveCount(mode === 'reactivate' ? 1 : 0);
  }
});
