import { Component, ChangeDetectorRef, DestroyRef, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { AdminHeaderComponent } from '../../../admin/admin-header.component';
import { adminUrl } from '../../../admin/admin-route.config';
import { CatalogTypesService, ManagedCatalogType } from '../../services/catalog-types.service';
@Component({ selector: 'app-admin-product-types', standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, AdminHeaderComponent],
  template: `
  <app-admin-header />
  <main class="min-h-screen pc-bg-page text-white px-6 py-8">
    <div class="max-w-4xl mx-auto space-y-6">
      <a [routerLink]="productsUrl" class="text-cyan-300 underline">Volver a productos</a>
      <h1 class="text-3xl font-bold">Tipos de producto</h1>
      <p class="text-slate-300">Administra los tipos disponibles al crear productos y en el catálogo.</p>
      <p *ngIf="error" role="alert" class="text-red-300">{{ error }}</p>
      <p *ngIf="success" role="status" class="text-green-300">{{ success }}</p>
      <form (ngSubmit)="save()" class="pc-panel p-5 rounded-lg space-y-4">
        <label for="type-name" class="block">Nombre del tipo *</label>
        <input id="type-name" name="label" [(ngModel)]="draft.label" required maxlength="100"
          class="w-full rounded border border-white/30 pc-bg-page p-3" placeholder="Ej. Procesadores" />
        <button [disabled]="busy" class="bg-cyan-600 rounded px-4 py-3">{{ draft.id ? 'Guardar cambios' : 'Crear tipo' }}</button>
        <button *ngIf="draft.id" type="button" (click)="reset()" class="px-4 py-3">Cancelar edición</button>
      </form>
      <div *ngIf="pendingDelete" class="border border-red-400 rounded p-5" role="alertdialog" aria-label="Confirmar eliminación">
        <p>¿Eliminar «{{ pendingDelete.label }}» del selector?</p>
        <button type="button" [disabled]="busy" (click)="remove()" class="bg-red-700 rounded px-4 py-3 mt-3">Confirmar eliminación</button>
        <button type="button" (click)="pendingDelete = null" class="px-4 py-3">Cancelar</button>
      </div>
      <ul class="space-y-3">
        <li *ngFor="let type of types" class="pc-panel rounded p-4 flex flex-wrap items-center gap-4">
          <span class="flex-1">{{ type.label }}</span>
          <button type="button" [disabled]="busy" (click)="edit(type)" [attr.aria-label]="'Editar ' + type.label" class="text-cyan-300 p-3">Editar</button>
          <button type="button" [disabled]="busy" (click)="pendingDelete = type" [attr.aria-label]="'Eliminar ' + type.label" class="text-red-300 p-3">Eliminar</button>
        </li>
      </ul>
    </div>
  </main>` })
export class AdminProductTypesComponent implements OnInit {
  private api = inject(CatalogTypesService);
  private cdr = inject(ChangeDetectorRef);
  private destroyRef = inject(DestroyRef);
  readonly productsUrl = adminUrl('products');
  types: ManagedCatalogType[] = [];
  draft: { id?: string; label: string } = { label: '' };
  pendingDelete: ManagedCatalogType | null = null;
  busy = false; error = ''; success = '';
  ngOnInit(): void { this.load(); }
  load(): void {
    this.api.list(true).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: types => { this.types = types.filter(type => type.active); this.cdr.markForCheck(); },
      error: () => { this.error = 'No se pudieron cargar los tipos. Reintenta o revisa tu acceso.'; this.cdr.markForCheck(); },
    });
  }
  reset(): void { this.draft = { label: '' }; }
  edit(type: ManagedCatalogType): void { this.draft = { id: type.id, label: type.label }; this.error = ''; this.success = ''; }
  save(): void {
    if (this.busy) return;
    this.execute(this.api.save(this.draft), this.draft.id ? 'Tipo actualizado.' : 'Tipo creado.');
  }
  remove(): void {
    if (!this.pendingDelete || this.busy) return;
    this.execute(this.api.remove(this.pendingDelete), 'Tipo eliminado del selector.');
  }
  private execute(operation: import('rxjs').Observable<unknown>, message: string): void {
    this.busy = true; this.error = ''; this.success = '';
    operation.pipe(finalize(() => { this.busy = false; this.cdr.markForCheck(); }), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.success = message; this.pendingDelete = null; this.reset(); this.load(); },
      error: error => this.error = error instanceof Error ? error.message : 'No se pudo guardar el cambio. Reintenta.',
    });
  }
}
