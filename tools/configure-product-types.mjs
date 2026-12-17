import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';


// Read-only plan by default. --write applies only the additive product type registry.
const write = process.argv.includes('--write');
const raw = process.env.DIRECTUS_EMAIL && process.env.DIRECTUS_PASSWORD ? '' :
  fs.readFileSync(path.join(os.homedir(), '.pcgamercdmx', 'directus-backend.txt'), 'utf8');
const line = key => raw.match(new RegExp(`^\\s*${key}\\s*[:=]\\s*(.+?)\\s*$`, 'im'))?.[1]?.trim();
const url = (process.env.DIRECTUS_URL || line('URL') || 'https://cms.test.pcgamercdmx.com').replace(/\/+$/, '');
const login = await fetch(`${url}/auth/login`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: process.env.DIRECTUS_EMAIL || line('Admin email'),
    password: process.env.DIRECTUS_PASSWORD || line('Admin password'), mode: 'json' }),
});
if (!login.ok) throw new Error(`No se pudo iniciar sesión (${login.status}).`);
const token = (await login.json()).data.access_token;
async function request(endpoint, method = 'GET', body) {
  const response = await fetch(`${url}${endpoint}`, { method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) throw new Error(`${method} ${endpoint} falló (${response.status}).`);
  return response.status === 204 ? null : response.json();
}
const collection = 'pc_product_types';
const fields = [
  { field: 'id', type: 'integer', schema: { is_primary_key: true, has_auto_increment: true }, meta: { hidden: true, readonly: true } },
  { field: 'slug', type: 'string', schema: { is_nullable: false, is_unique: true }, meta: { interface: 'input', readonly: true } },
  { field: 'label', type: 'string', schema: { is_nullable: false, is_unique: true, max_length: 100 }, meta: { interface: 'input', required: true } },
  { field: 'active', type: 'boolean', schema: { default_value: true }, meta: { interface: 'boolean' } },
];
const exists = (await request('/collections')).data.some(item => item.collection === collection);
const access = (await request('/access?filter[role][_null]=true&filter[user][_null]=true&fields=policy')).data;
if (access.length !== 1) throw new Error('No hay una única política pública.');
const policy = access[0].policy;
const permissions = (await request(`/permissions?filter[policy][_eq]=${policy}&filter[collection][_eq]=${collection}`)).data;
if (permissions.some(item => item.action !== 'read')) throw new Error('Permisos públicos inesperados.');
process.stdout.write(JSON.stringify({ url, mode: write ? 'write' : 'dry-run', createCollection: !exists, createPublicRead: !permissions.length }) + '\n');
if (write) {
  if (!exists) await request('/collections', 'POST', { collection, schema: {}, meta: { icon: 'category', note: 'Tipos de producto compartidos por el catálogo y el editor' }, fields });
  if (!permissions.length) await request('/permissions', 'POST', { policy, collection, action: 'read', permissions: {}, fields: ['id', 'slug', 'label', 'active'] });
  const check = await fetch(`${url}/items/${collection}?fields=id,slug,label,active&limit=1`);
  if (!check.ok) throw new Error(`Falló lectura pública (${check.status}).`);
  process.stdout.write('Registro de tipos listo. No se modificaron productos existentes.\n');
}
