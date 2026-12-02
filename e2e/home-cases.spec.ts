import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const images = Array.from({ length: 16 }, (_, id) => ({
  id, src: `/assets/img/ensambles/gama-alta/${id % 2 ? 'workstation' : 'hyperion'}.jpg?case=${id}`,
  title: `Gabinete ${id}`, alt: `Gabinete ${id}`, category: 'gabinetes',
  description: '', tags: [], published: true, sort_order: id,
}));

test('case mosaic fills desktop rows and changes selection on reload', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.route('**/items/pc_gallery_images?**', route => route.fulfill({ json: { data: images } }));
  await page.goto('/');
  const cards = page.locator('app-home-cases-section .case-card');
  await expect(cards).toHaveCount(9);
  await cards.first().scrollIntoViewIfNeeded();
  const firstVisit = await cards.locator('img').evaluateAll(nodes => nodes.map(n => n.getAttribute('src')));
  const boxes = await cards.evaluateAll(nodes => nodes.map(n => {
    const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, height: r.height };
  }));
  expect(boxes[0].height).toBe(536);
  expect(boxes[1].bottom + 24).toBe(boxes[3].y);
  expect(boxes[0].bottom).toBe(boxes[4].bottom);
  expect(boxes[5].x).toBe(boxes[0].x);
  expect(boxes[8].right).toBe(boxes[2].right);
  expect(new Set(boxes.slice(5).map(b => b.bottom)).size).toBe(1);
  await cards.last().scrollIntoViewIfNeeded();
  await expect.poll(() => cards.locator('img').evaluateAll(nodes => nodes.every(n => (n as HTMLImageElement).complete && (n as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await page.locator('app-home-cases-section section').screenshot({ path: 'test-results/cases-desktop.png' });
  await page.reload();
  await expect(cards).toHaveCount(9);
  const secondVisit = await cards.locator('img').evaluateAll(nodes => nodes.map(n => n.getAttribute('src')));
  expect(secondVisit.some(src => !firstVisit.includes(src))).toBe(true);
  expect(secondVisit[0]).not.toBe(firstVisit[0]);
  await page.setViewportSize({ width: 390, height: 844 });
  await cards.first().scrollIntoViewIfNeeded();
  expect(await cards.evaluateAll(nodes => nodes.every(n => {
    const r = n.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth;
  }))).toBe(true);
  await expect.poll(() => cards.first().locator('img').evaluate(n => (n as HTMLImageElement).complete && (n as HTMLImageElement).naturalWidth > 0)).toBe(true);
  await page.screenshot({ path: 'test-results/cases-mobile.png' });
});

test('empty gallery does not leave an empty section', async ({ page }) => {
  await page.route('**/items/pc_gallery_images?**', route => route.fulfill({ json: { data: [] } }));
  await page.goto('/');
  await expect(page.locator('app-home-cases-section')).toBeAttached();
  await expect(page.locator('app-home-cases-section section')).toHaveCount(0);
});
for (const width of [640, 768, 1023]) {
  for (const count of [4, 9]) {
    test(`tablet uses two equal columns at ${width}px with ${count} images`, async ({ page }) => {
      await page.setViewportSize({ width, height: 1000 });
      await page.route('**/items/pc_gallery_images?**', route => route.fulfill({ json: { data: images.slice(0, count) } }));
      await page.goto('/');
      const cards = page.locator('app-home-cases-section .case-card');
      await expect(cards).toHaveCount(count);
      const boxes = await cards.evaluateAll(nodes => nodes.map(node => {
        const rect = node.getBoundingClientRect();
        return { x: rect.x, y: rect.y, width: rect.width };
      }));
      for (let i = 0; i < count; i++) {
        expect(boxes[i].width).toBeCloseTo(boxes[0].width, 1);
        expect(boxes[i].x).toBeCloseTo(boxes[i % 2].x, 1);
        if (i % 2 === 1) expect(boxes[i].y).toBe(boxes[i - 1].y);
      }
    });
  }
}

test('639px uses one column', async ({ page }) => {
  await page.setViewportSize({ width: 639, height: 1000 });
  await page.route('**/items/pc_gallery_images?**', route => route.fulfill({ json: { data: images.slice(0, 4) } }));
  await page.goto('/');
  const cards = page.locator('app-home-cases-section .case-card');
  await expect(cards).toHaveCount(4);
  const boxes = await cards.evaluateAll(nodes => nodes.map(node => {
    const rect = node.getBoundingClientRect(); return { x: rect.x, y: rect.y };
  }));
  expect(new Set(boxes.map(box => box.x)).size).toBe(1);
  expect(new Set(boxes.map(box => box.y)).size).toBe(4);
});


test('case links announce each cabinet name only once', async ({ page }) => {
  await page.route('**/items/pc_gallery_images?**', route => route.fulfill({ json: { data: images.slice(0, 4) } }));
  await page.goto('/');
  const section = page.locator('app-home-cases-section');
  await expect(section.locator('.case-card')).toHaveCount(4);
  await section.scrollIntoViewIfNeeded();
  const results = await new AxeBuilder({ page }).include('app-home-cases-section').withRules(['image-redundant-alt', 'link-name']).analyze();
  expect(results.violations).toEqual([]);
  for (const image of images.slice(0, 4)) {
    await expect(section.getByRole('link', { name: image.title, exact: true })).toHaveCount(1);
  }
});
