import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { CATALOG_CATEGORIES, catalogCategoryPath } from '../src/app/features/products/catalog-categories';

test('catalog navigation, URL state, history and detail preserve the document', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/productos');
  await expect(page.locator('[data-catalog] article').first()).toBeVisible();
  await expect(page).toHaveURL(/\/productos\/?$/);
  await expect(page.getByRole('heading', { name: 'Todos los productos', exact: true })).toBeVisible();
  await expect(page.locator('app-catalog button.search-button')).not.toHaveAttribute('jsaction', /.+/);
  await expect(page.getByText('Cargando productos…', { exact: true })).toHaveCount(0);
  await page.evaluate(() => (window as any).__catalogDocument = 'same');
  const unfilteredCount = await page.locator('[data-catalog] article').count();
  await expect(page.getByRole('combobox', { name: 'Tipo de producto' })).not.toHaveAttribute('jsaction', /.+/);
  await page.getByRole('combobox', { name: 'Tipo de producto' }).selectOption('keyboard');
  await expect(page).toHaveURL(/\/productos\?type=keyboard$/);
  await expect(page.getByRole('combobox', { name: 'Tipo de producto' }).locator('option:checked')).toContainText('Teclados');
  const count = await page.locator('[data-catalog] article').count();
  expect(count).toBeGreaterThan(0);
  await page.getByRole('searchbox', { name: 'Buscar productos' }).fill('zzznothingmatches');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No hay productos con esos filtros' })).toBeVisible();
  await expect(page).toHaveURL(/q=zzznothingmatches/);
  await page.reload();
  await expect(page.getByRole('searchbox')).toHaveValue('zzznothingmatches');
  await expect(page.getByRole('heading', { name: 'No hay productos con esos filtros' })).toBeVisible();
  await page.evaluate(() => (window as any).__catalogDocument = 'same');
  await page.getByRole('button', { name: 'Limpiar filtros y búsqueda' }).click();
  await expect(page.locator('[data-catalog] article')).toHaveCount(unfilteredCount);
  await page.goBack();
  await expect(page.getByRole('searchbox')).toHaveValue('zzznothingmatches');
  await page.goForward();
  await expect(page.locator('[data-catalog] article')).toHaveCount(unfilteredCount);
  expect(await page.evaluate(() => (window as any).__catalogDocument)).toBe('same');
  const detail = page.locator('[data-catalog] article a').first();
  const href = await detail.getAttribute('href');
  await detail.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.locator('[data-catalog]')).toHaveCount(0);
  await expect(page.locator('h1')).toBeVisible();
  await page.reload();
  await expect(page.locator('h1')).toBeVisible();
  expect(errors).toEqual([]);
});

test('filters combine, preserve the category and support keyboard closing', async ({ page }) => {
  await page.goto('/productos/perifericos/keyboard');
  await expect(page.locator('[data-catalog] article').first()).toBeVisible();
  const toggle = page.getByRole('button', { name: 'Filtros', exact: true });
  // Wait for Angular to finish replaying early events before asserting focus.
  await expect(toggle).not.toHaveAttribute('jsaction', /.+/);
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#catalog-filters')).toBeVisible();
  await page.getByLabel('Precio mínimo (MXN)').fill('9999999');
  await page.getByLabel('Precio mínimo (MXN)').press('Tab');
  await expect(page.getByRole('heading', { name: 'No hay productos con esos filtros' })).toBeVisible();
  await page.getByLabel('Precio máximo (MXN)').focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('#catalog-filters')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Filtros (1)' })).toBeFocused();
  await page.getByRole('button', { name: 'Limpiar filtros y búsqueda' }).click();
  await expect(page).toHaveURL(/\/productos\/perifericos\/keyboard\/?$/);
  await expect(page.locator('[data-catalog] article').first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Tipo de producto' }).locator('option:checked')).toContainText('Teclados');
});

for (const width of [360, 768, 1440]) {
  test(`catalog is accessible without page overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/productos/hardware-accesorios/ram');
    await expect(page.locator('[data-catalog] article').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const active = page.getByRole('combobox', { name: 'Tipo de producto' });
    await expect(active).toBeInViewport({ ratio: 1 });
    const box = await active.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    const audit = await new AxeBuilder({ page }).include('[data-catalog]').analyze();
    expect(audit.violations).toEqual([]);
  });
}

test('every catalog route has initial HTML and its own metadata', async ({ request }) => {
  const paths = ['productos', 'productos/perifericos', 'productos/hardware-accesorios', ...CATALOG_CATEGORIES.map(catalogCategoryPath)];
  for (const path of paths) {
    const response = await request.get(`/${path}/`);
    expect(response.ok(), path).toBe(true);
    const html = await response.text();
    expect(html, path).toContain('data-catalog');
    expect(html, path).toContain(`href="https://pcgamercdmx.com/${path}"`);
    expect(html, path).toMatch(/<meta name="description" content="[^"]+"/);
    if (path === 'productos' || path.endsWith('/keyboard') || path.endsWith('/ram')) expect(html, path).toContain('<article');
    const category = CATALOG_CATEGORIES.find(item => catalogCategoryPath(item) === path);
    if (category) expect(html, path).toContain(`<title>${category.label} | PC Gamer CDMX</title>`);
  }
});

test('CMS aliases retain grouped products and canonical metadata', async ({ page, request }) => {
  const response = await request.get('/productos/perifericos/perifericos-teclados/');
  const html = await response.text();
  expect(html).toContain('href="https://pcgamercdmx.com/productos/perifericos/keyboard"');
  expect(html).toContain('<article');
  await page.goto('/productos/perifericos/perifericos-teclados');
  await expect(page.getByRole('combobox', { name: 'Tipo de producto' }).locator('option:checked')).toContainText('Teclados');
  await expect(page.getByRole('combobox', { name: 'Tipo de producto' }).locator('option[value="keyboard"]')).toHaveCount(1);
  await expect(page.locator('[data-catalog] article').first()).toBeVisible();
  const cmsResponse = await request.get('/productos/perifericos/perifericos-capturadora/');
  expect(await cmsResponse.text()).toContain('<title>Capturadora | PC Gamer CDMX</title>');
});

test('brand and product type combine and survive reload and history', async ({ page }) => {
  await page.goto('/productos?brand=gigabyte&type=motherboard');
  const cards = page.locator('[data-catalog] article');
  await expect(cards.first()).toBeVisible();
  await expect(page.getByLabel('Tipo de producto', { exact: true })).toHaveValue('motherboard');
  await expect(page.locator('app-catalog button.search-button')).not.toHaveAttribute('jsaction', /.+/);
  const count = await cards.count();
  const title = await cards.first().locator('h3').innerText();
  const words = title.trim().split(/\s+/);
  await page.getByRole('searchbox').fill(`${words.at(-1)} ${words[0]}`);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(cards.first()).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Tipo de producto', { exact: true })).toHaveValue('motherboard');
  await expect(cards.first()).toBeVisible();
  await page.getByLabel('Tipo de producto', { exact: true }).selectOption('keyboard');
  await expect(page).toHaveURL(/type=keyboard/);
  await page.goBack();
  await expect(page.getByLabel('Tipo de producto', { exact: true })).toHaveValue('motherboard');
  expect(await cards.count()).toBeLessThanOrEqual(count);
});

test('manufacturers stay in the brand filter and legacy category links return to the catalog', async ({ page }) => {
  await page.goto('/productos/hardware-accesorios');
  await expect(page.locator('[data-catalog] article').first()).toBeVisible();
  const types = page.getByRole('combobox', { name: 'Tipo de producto' });
  for (const brand of ['AMD', 'ASUS', 'MSI', 'Gigabyte']) {
    await expect(types.getByRole('option', { name: new RegExp(`^${brand}$`, 'i') })).toHaveCount(0);
  }
  await expect(page.getByLabel('Marca', { exact: true }).locator('option[value="Gigabyte"]')).toHaveCount(1);
  await page.goto('/productos/hardware-accesorios/componentes-gigabyte-tarjeta-madre?brand=gigabyte&type=motherboard');
  await expect(page).toHaveURL(/\/productos\/hardware-accesorios\?brand=gigabyte&type=motherboard$/);
  await expect(page.getByLabel('Marca', { exact: true })).toHaveValue('Gigabyte');
  await expect(page.getByLabel('Tipo de producto', { exact: true })).toHaveValue('motherboard');
  await expect(page.locator('[data-catalog] article').first()).toBeVisible();
});


test('product types have one clean label without legacy group suffixes', async ({ page }) => {
  await page.goto('/productos');
  const select = page.getByRole('combobox', { name: 'Tipo de producto' });
  await expect(select).toBeVisible();
  const labels = await select.locator('option').allTextContents();
  expect(labels.some(label => /Hardware y accesorios|—|Periféricos/.test(label))).toBe(false);
  expect(labels.filter(label => /tarjetas? gr[aá]ficas?/i.test(label))).toEqual(['Tarjetas gráficas']);
  expect(new Set(labels).size).toBe(labels.length);
  await expect(select).not.toHaveAttribute('jsaction', /.+/);
  await select.selectOption('gpu');
  await expect(page).toHaveURL(/type=gpu/);
});
