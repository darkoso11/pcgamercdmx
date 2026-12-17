import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const write = process.argv.includes('--write');
const raw = process.env.DIRECTUS_EMAIL && process.env.DIRECTUS_PASSWORD ? '' :
  fs.readFileSync(path.join(os.homedir(), '.pcgamercdmx', 'directus-backend.txt'), 'utf8');
const line = key => raw.match(new RegExp(`^\\s*${key}\\s*[:=]\\s*(.+?)\\s*$`, 'im'))?.[1]?.trim();
const url = (process.env.DIRECTUS_URL || line('URL') || 'https://cms.test.pcgamercdmx.com').replace(/\/+$/, '');
const login = await fetch(`${url}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: process.env.DIRECTUS_EMAIL || line('Admin email'), password: process.env.DIRECTUS_PASSWORD || line('Admin password'), mode: 'json' }) });
if (!login.ok) throw new Error(`Login failed (${login.status})`);
const token = (await login.json()).data.access_token;
async function request(endpoint, method = 'GET', body) {
  const response = await fetch(`${url}${endpoint}`, { method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}) });
  if (!response.ok) throw new Error(`${method} ${endpoint}: ${response.status} ${(await response.text()).slice(0, 350)}`);
  return response.status === 204 ? null : response.json();
}
const id = { field: 'id', type: 'integer', schema: { is_primary_key: true, has_auto_increment: true }, meta: { hidden: true, readonly: true } };
const collection = 'pc_home_banners';
const fields = [id, ...['editor', 'published'].map(field => ({
  field, type: 'json', meta: { interface: 'input-code', special: ['cast-json'] }
}))];
const existing = (await request('/collections')).data;
const access = (await request('/access?filter[role][_null]=true&filter[user][_null]=true&fields=policy')).data;
if (access.length !== 1) throw new Error('Expected one public policy');
const policy = access[0].policy;
const permissions = (await request(`/permissions?filter[policy][_eq]=${policy}&filter[collection][_eq]=${collection}`)).data;
if (write) {
  if (!existing.some(c => c.collection === collection)) {
    await request('/collections', 'POST', { collection, schema: {}, meta: { icon: 'view_carousel' }, fields });
  }
  if (!(await request('/items/pc_home_banners?filter[id][_eq]=1')).data.length) {
    const empty = { heroBanners: [], banners: [] };
    await request('/items/pc_home_banners', 'POST', { id: 1, editor: empty, published: empty });
  }
  if (!permissions.length) await request('/permissions', 'POST', {
    policy, collection, action: 'read', permissions: { id: { _eq: 1 } }, fields: ['id', 'published']
  });
}
