import { Injectable } from '@angular/core';
import { Observable, of, forkJoin, throwError } from 'rxjs';
import { map, switchMap, catchError } from 'rxjs/operators';
import { DirectusApiService } from '../../../core/services/directus-api.service';
import { normalizeCatalogText, catalogProductType } from '../catalog-filters';
import { buildCatalogCategories } from '../catalog-categories';
import { DirectusCategoryRecord, DirectusSubcategoryRecord, DirectusProductRecord, mapDirectusProductToCatalogProduct } from '../../../core/services/directus-content.mapper';

export interface ManagedCatalogType { id?: string; slug: string; label: string; active: boolean; }
@Injectable({ providedIn: 'root' })
export class CatalogTypesService {
  constructor(private api: DirectusApiService) {}
  list(auth = false): Observable<ManagedCatalogType[]> {
    if (!this.api.isEnabled('catalog')) return throwError(() => new Error('El catálogo no está disponible.'));
    return this.api.readItems<ManagedCatalogType>('pc_product_types', { fields: 'id,slug,label,active', sort: 'label', limit: -1 }, { auth })
      .pipe(map(result => result.data.map(type => ({ ...type, id: String(type.id) }))));
  }
  publicTypes(): Observable<ManagedCatalogType[]> {
    return this.list().pipe(map(types => types.filter(type => type.active)));
  }
  publicTypeState(): Observable<{ types: ManagedCatalogType[]; error: boolean }> {
    return this.publicTypes().pipe(map(types => ({ types, error: false })),
      catchError(() => of({ types: [], error: true })));
  }
  save(draft: { id?: string; label: string }): Observable<ManagedCatalogType> {
    const label = draft.label.trim().replace(/\s+/g, ' ');
    if (!label || label.length > 100) return throwError(() => new Error('Escribe un nombre de entre 1 y 100 caracteres.'));
    return this.list(true).pipe(switchMap(types => {
      if (types.some(type => type.active && type.id !== draft.id && normalizeCatalogText(type.label) === normalizeCatalogText(label))) {
        return throwError(() => new Error('Ya existe un tipo con ese nombre.'));
      }
      const current = draft.id ? types.find(type => type.id === draft.id) : types.find(type => !type.active && normalizeCatalogText(type.label) === normalizeCatalogText(label));
      if (draft.id && !current) return throwError(() => new Error('El tipo ya no existe. Recarga la lista.'));
      const slug = 'type-' + crypto.randomUUID();
      return current
        ? this.api.updateItem<ManagedCatalogType>('pc_product_types', current.id!, { label, active: true }, { auth: true }).pipe(map(result => result.data))
        : this.api.createItem<ManagedCatalogType>('pc_product_types', { slug, label, active: true }, { auth: true }).pipe(map(result => result.data));
    }));
  }
  remove(type: ManagedCatalogType): Observable<unknown> {
    return forkJoin({
      products: this.api.readItems<DirectusProductRecord>('pc_products', { fields: 'id,title,category,subcategory,specifications', limit: -1 }, { auth: true }),
      parents: this.api.readItems<DirectusCategoryRecord>('pc_categories', { fields: '*', limit: -1 }, { auth: true }),
      children: this.api.readItems<DirectusSubcategoryRecord>('pc_subcategories', { fields: '*', limit: -1 }, { auth: true }),
    }).pipe(switchMap(({ products, parents, children }) => {
      const taxonomy = buildCatalogCategories(parents.data.map(row => ({ ...row, published: true })), children.data.map(row => ({ ...row, published: true })));
      if (products.data.some(product => catalogProductType(mapDirectusProductToCatalogProduct(product), taxonomy) === type.slug)) {
        return throwError(() => new Error('Este tipo tiene productos asignados, incluidos los pausados. Cambia su tipo antes de eliminarlo.'));
      }
      // Retain its stable key so imported aliases cannot recreate a deleted type.
      return this.api.updateItem('pc_product_types', type.id!, { active: false }, { auth: true });
    }));
  }
}
