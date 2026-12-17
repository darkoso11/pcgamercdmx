import { of } from 'rxjs';
import { DirectusApiService } from '../../../core/services/directus-api.service';

export function createHomeCms() {
  const api = jasmine.createSpyObj<DirectusApiService>('cms', ['readItem', 'updateItem']);
  const empty = { banners: [], heroBanners: [] };
  let row: Record<string, unknown> = { editor: empty, published: empty };
  api.readItem.and.callFake(<T>(...[, , query]: Parameters<DirectusApiService['readItem']>) => {
    const field = String(query?.['fields']);
    return of({ data: { [field]: row[field] } as T });
  });
  api.updateItem.and.callFake(<T>(...[, , payload]: Parameters<DirectusApiService['updateItem']>) => {
    row = payload;
    return of({ data: row as T });
  });
  return api;
}
