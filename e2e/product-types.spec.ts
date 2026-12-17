import { expect, test } from '@playwright/test';
import { CATALOG_TYPES } from '../src/app/features/products/catalog-types';

test('creates, renames and removes shared types without group suffixes', async ({ page }) => {
  let types = CATALOG_TYPES.map((type, index) => ({ id: String(index + 1), slug: type.slug, label: type.label, active: true }));
  let assigned = false;
  let savedProduct: any;
  await page.addInitScript(() => localStorage.setItem('pcgamercdmx_directus_access_token', 'test-types-session'));
  await page.route('https://cms.test.pcgamercdmx.com/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    let data: unknown = [];
    if (path === '/users/me') data = { id: 'test-editor' };
    if (path === '/items/pc_product_types') {
      if (method === 'POST') {
        const row = { ...route.request().postDataJSON(), id: String(types.length + 1) };
        types.push(row); data = row;
      } else data = types;
    }
    if (path.startsWith('/items/pc_product_types/') && method === 'PATCH') {
      const id = path.split('/').pop();
      const row = types.find(type => type.id === id)!;
      Object.assign(row, route.request().postDataJSON()); data = row;
    }
    if (path === '/items/pc_products' && assigned) data = [{ id: '1', title: 'Producto pausado', category: 'component', subcategory: types.find(type => type.label === 'Soportes para GPU')!.slug, published: false }];
    if (path === '/items/pc_products' && method === 'POST') { savedProduct = route.request().postDataJSON(); data = { ...savedProduct, id: 'saved-product' }; }
    await route.fulfill({ json: { data } });
  });
  await page.goto('/control-pcg-cdmx-2026/products/categories');
  await page.getByLabel('Nombre del tipo').fill('Soportes');
  await page.getByRole('button', { name: 'Crear tipo', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Tipo creado.');
  const created = types.find(type => type.label === 'Soportes')!;
  const createdSlug = created.slug;
  const createdId = created.id;
  await page.getByRole('button', { name: 'Editar Soportes', exact: true }).click();
  await page.getByLabel('Nombre del tipo').fill('Soportes para GPU');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByRole('status')).toHaveText('Tipo actualizado.');
  expect(types.find(type => type.id === createdId)?.slug).toBe(createdSlug);
  await page.getByLabel('Nombre del tipo').fill('Soportes');
  await page.getByRole('button', { name: 'Crear tipo', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Tipo creado.');
  expect(types.find(type => type.label === 'Soportes')!.slug).not.toBe(createdSlug);
  await page.goto('/productos');
  const select = page.getByRole('combobox', { name: 'Tipo de producto' });
  await expect(select.locator(`option[value="${createdSlug}"]`)).toHaveText('Soportes para GPU');
  await page.goto('/control-pcg-cdmx-2026/products/new');
  await page.getByLabel('Tipo de producto', { exact: false }).selectOption(createdSlug);
  await page.locator('[formcontrolname="title"]').fill('Soporte de prueba');
  await page.locator('[formcontrolname="slug"]').fill('soporte-prueba');
  await page.getByRole('button', { name: /Guardar Privado/ }).first().click();
  await expect.poll(() => savedProduct?.subcategory).toBe(createdSlug);
  expect(savedProduct.specifications.admin.productType).toBe(createdSlug);
  assigned = true;
  await page.goto('/control-pcg-cdmx-2026/products/categories');
  await page.getByRole('button', { name: 'Eliminar Soportes para GPU' }).click();
  await page.getByRole('button', { name: 'Confirmar eliminación' }).click();
  await expect(page.getByRole('alert', { exact: true })).toContainText('productos asignados');
  expect(types.find(type => type.id === createdId)?.active).toBe(true);
  assigned = false;
  await page.getByRole('button', { name: 'Confirmar eliminación' }).click();
  await expect(page.getByRole('status')).toHaveText('Tipo eliminado del selector.');
  await page.goto('/productos');
  await expect(page.getByRole('combobox', { name: 'Tipo de producto' }).locator(`option[value="${createdSlug}"]`)).toHaveCount(0);
});
