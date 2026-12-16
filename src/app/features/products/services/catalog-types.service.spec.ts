import { firstValueFrom, of, throwError } from 'rxjs';
import { CatalogTypesService, ManagedCatalogType } from './catalog-types.service';

describe('Managed catalog types', () => {
  function setup() {
    const rows: ManagedCatalogType[] = [];
    const api = {
      isEnabled: () => true,
      readItems: jasmine.createSpy().and.callFake(() => of({ data: rows })),
      createItem: jasmine.createSpy().and.callFake((_collection, payload) => {
        if (rows.some(row => row.slug === payload.slug)) return throwError(() => new Error('Duplicate slug'));
        const row = { ...payload, id: String(rows.length + 1) }; rows.push(row); return of({ data: row });
      }),
      updateItem: jasmine.createSpy().and.callFake((_collection, id, patch) => {
        const row = rows.find(item => item.id === id)!; Object.assign(row, patch); return of({ data: row });
      }),
    };
    return { api, rows, service: new CatalogTypesService(api as any) };
  }
  it('allows reusing an old name after renaming without changing the original identity', async () => {
    const { service } = setup();
    const first = await firstValueFrom(service.save({ label: 'Soportes' }));
    const key = first.slug;
    await firstValueFrom(service.save({ id: first.id, label: 'Bases' }));
    const second = await firstValueFrom(service.save({ label: 'Soportes' }));
    expect(first.slug).toBe(key);
    expect(second.slug).not.toBe(key);
    expect(second.id).not.toBe(first.id);
  });
  it('does not create duplicate active labels', async () => {
    const { service, api } = setup();
    await firstValueFrom(service.save({ label: 'Soportes' }));
    await expectAsync(firstValueFrom(service.save({ label: ' SOPÓRTES ' }))).toBeRejectedWithError('Ya existe un tipo con ese nombre.');
    expect(api.createItem).toHaveBeenCalledTimes(1);
  });
  it('uses only the remote list, including a legitimately empty list', async () => {
    const { service, rows } = setup();
    expect(await firstValueFrom(service.publicTypeState())).toEqual({ types: [], error: false });
    rows.push({ id: '1', slug: 'type-custom', label: 'Personalizada', active: true });
    expect((await firstValueFrom(service.publicTypes())).map(row => row.label)).toEqual(['Personalizada']);
  });
  it('reports failure instead of returning default categories', async () => {
    const { service, api } = setup();
    api.readItems.and.returnValue(throwError(() => new Error('Offline')));
    expect(await firstValueFrom(service.publicTypeState())).toEqual({ types: [], error: true });
  });
});
