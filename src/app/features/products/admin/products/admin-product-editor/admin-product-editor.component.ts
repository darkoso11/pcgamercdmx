import { CatalogTypesService } from '../../../services/catalog-types.service';
import { catalogTypeForSlug, catalogTypeGroup } from '../../../catalog-types';
import { ChangeDetectorRef, Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, ActivatedRoute, Router } from '@angular/router';
import { ReactiveFormsModule, FormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { CatalogBrand, brandMatches } from '../../../catalog-brands';
import { Subject } from 'rxjs';
import { finalize, switchMap, takeUntil, timeout } from 'rxjs/operators';
import { AdminHeaderComponent } from '../../../../admin/admin-header.component';
import { adminUrl } from '../../../../admin/admin-route.config';
import { ProductsAdminService, Product, Category } from '../../shared/products-admin.service';
import {
  getCatalogSaveErrorMessage,
  isSupportedCatalogImageFile,
  prepareCatalogImagesForSave
} from '../../shared/catalog-image-save.utils';
import { asTrimmedText, normalizeCatalogSlug } from '../../shared/catalog-form.utils';

// Tipos de producto disponibles
export interface ProductType {
  id: string;
  name: string;
  icon: string;
  specs: string[];
}

@Component({
  selector: 'app-admin-product-editor',
  standalone: true,
  imports: [CommonModule, RouterModule, ReactiveFormsModule, FormsModule, AdminHeaderComponent],
  templateUrl: './admin-product-editor.component.html'
})
export class AdminProductEditorComponent implements OnInit, OnDestroy {
  readonly adminProductsUrl = adminUrl('products');
  form!: FormGroup;
  isEditMode = false;
  loading = false;
  successMessage = '';
  errorMessage = '';
  productId: string | null = null;
  private loadedCategory: Product['category'] | null = null;
  galleryImages: string[] = [];
  newGalleryImage = '';
  private selectedMainImageFile: File | null = null;
  private selectedGalleryImageFiles = new Map<string, File>();

  // Categorías y subcategorías
  categorias: Category[] = [];

  readonly typesUrl = adminUrl('products/categories');
  catalogTypes: Array<{ slug: string; label: string }> = [];
  typesLoading = true;
  typeLoadError = '';
  cargarTipos(): void {
    this.typesLoading = true;
    this.catalogTypes = [];
    this.typeLoadError = '';
    this.typeRegistry.list(true).pipe(takeUntil(this.destroy$)).subscribe({
      next: types => { this.typesLoading = false; this.catalogTypes = types.filter(type => type.active); this.restoreCatalogType(); this.cdr.detectChanges(); },
      error: () => { this.typesLoading = false; this.typeLoadError = 'No se pudieron cargar los tipos.'; this.cdr.detectChanges(); },
    });
  }
  catalogType = '';

  // Tipos de productos
  productTypes: ProductType[] = [
    {
      id: 'componente',
      name: 'Componente',
      icon: 'fa-microchip',
      specs: ['marca', 'modelo', 'especificaciones']
    },
    {
      id: 'periferico',
      name: 'Periférico',
      icon: 'fa-mouse',
      specs: ['marca', 'tipo', 'conexion']
    },
    {
      id: 'gabinete',
      name: 'Gabinete',
      icon: 'fa-box',
      specs: ['marca', 'tamaño', 'material', 'puertos']
    },
    {
      id: 'otro',
      name: 'Otro',
      icon: 'fa-cube',
      specs: ['marca', 'especificacion-personalizada']
    }
  ];

  readonly brandsUrl = adminUrl('brands');
  brands: CatalogBrand[] = [];
  marcas: string[] = [];
  brandLoadError = '';

  cargarMarcas(): void {
    this.brandLoadError = '';
    this.productsAdminService.getBrands().pipe(takeUntil(this.destroy$)).subscribe({
      next: brands => {
        this.brands = brands;
        const current = String(this.form.get('brand')?.value ?? '');
        const match = brands.find(brand => brandMatches(brand, current));
        if (match) this.form.get('brand')?.setValue(match.name);
        this.marcas = [...new Set([...brands.map(brand => brand.name), ...(current && !match ? [current] : [])])];
        this.cdr.detectChanges();
      },
      error: () => { this.brandLoadError = 'No se pudieron cargar las marcas. Intenta recargar.'; this.cdr.detectChanges(); }
    });
  }

  private destroy$ = new Subject<void>();

  constructor(
    private fb: FormBuilder,
    private productsAdminService: ProductsAdminService,
    private route: ActivatedRoute,
    private router: Router,
    private cdr: ChangeDetectorRef,
    private typeRegistry: CatalogTypesService
  ) {
    this.initializeForm();
  }

  initializeForm(): void {
    this.form = this.fb.group({
      // Sección 1: Tipo y Marca
      productType: ['', Validators.required],
      brand: ['', Validators.required],

      // Sección 2: Categoría y Subcategoría
      categoryId: ['', Validators.required],
      subcategoryId: ['', Validators.required],

      // Sección 3: Información Básica
      title: ['', [Validators.required, Validators.minLength(3)]],
      slug: ['', [Validators.required, Validators.pattern(/^[a-z0-9-]+$/)]],
      description: ['', [Validators.required, Validators.minLength(10)]],

      // Sección 4: Especificaciones Dinámicas
      modelo: [''],
      tipo: [''],
      conexion: [''],
      tamaño: [''],
      material: [''],
      puertos: [''],
      especificacionPersonalizada: [''],

      // Sección 5: Precios
      price: [0, [Validators.required, Validators.min(0)]],
      discountPrice: [0],
      discountPercent: [0, [Validators.min(0), Validators.max(100)]],
      currency: ['MXN'],
      pricingMode: ['manual'],
      syncProvider: [''],
      providerProductId: [''],
      providerSku: [''],
      lastPriceSyncedAt: [{ value: '', disabled: true }],
      lastSyncStatus: [{ value: '', disabled: true }],
      lastSyncError: [{ value: '', disabled: true }],

      // Sección 6: Stock
      stock: [0, [Validators.required, Validators.min(0)]],
      lowStockAlert: [5, Validators.min(0)],
      sku: [''],
      supplier: [''],

      // Sección 7: Medios
      image: ['', Validators.required],
      gallery: [[]],

      // Sección 8: SEO
      metaDescription: [''],
      keywords: [''],

      // Sección 9: Publicación
      published: [false],
      featured: [false],
      internalNotes: ['']
    });
  }

  ngOnInit(): void {
    this.cargarTipos();
    this.cargarCategorias();
    this.cargarMarcas();
    
    this.route.params.pipe(takeUntil(this.destroy$)).subscribe((params) => {
      if (params['id']) {
        this.isEditMode = true;
        this.productId = params['id'];
        this.cargarProducto(params['id']);
      }
    });


  }

  cargarCategorias(): void {
    this.productsAdminService
      .getAllCategories()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (categorias) => {
          this.categorias = categorias;
          this.restoreCatalogType();
          this.cdr.detectChanges();
        },
        error: () => {
          this.errorMessage = 'Error cargando categorías';
        }
      });
  }

  cargarProducto(id: string): void {
    this.loading = true;
    this.productsAdminService
      .getProductById(id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (product: any) => {
          if (product) {
            this.loadedCategory = product.category || null;
            if (product.brand && !this.marcas.includes(product.brand)) this.marcas.push(product.brand);
            this.galleryImages = product.gallery || [];
            this.form.patchValue({
              productType: product.productType || '',
              brand: product.brand || '',
              categoryId: product.categoryId || '',
              subcategoryId: product.subcategoryId || '',
              title: product.title,
              slug: product.slug,
              description: product.description,
              modelo: product.modelo || '',
              tipo: product.tipo || '',
              conexion: product.conexion || '',
              tamaño: product.tamaño || '',
              material: product.material || '',
              puertos: product.puertos || '',
              especificacionPersonalizada: product.especificacionPersonalizada || '',
              price: product.price,
              discountPrice: product.discountPrice || 0,
              discountPercent: product.discountPercent || 0,
              currency: product.currency || 'MXN',
              pricingMode: product.pricingMode || 'manual',
              syncProvider: product.syncProvider || '',
              providerProductId: product.providerProductId || '',
              providerSku: product.providerSku || '',
              lastPriceSyncedAt: product.lastPriceSyncedAt || '',
              lastSyncStatus: product.lastSyncStatus || '',
              lastSyncError: product.lastSyncError || '',
              stock: product.stock,
              lowStockAlert: product.lowStockAlert || 5,
              sku: product.sku || '',
              image: product.image,
              gallery: product.gallery || [],
              metaDescription: product.metaDescription || '',
              keywords: product.keywords ? product.keywords.join(', ') : '',
              published: product.published || false,
              featured: product.featured || false,
              internalNotes: product.internalNotes || ''
            }, { emitEvent: false });


          }
          this.restoreCatalogType();
          this.loading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.errorMessage = 'Error cargando el producto';
          this.loading = false;
          this.cdr.detectChanges();
        }
      });
  }

  selectCatalogType(type: string): void {
    if (!this.catalogTypes.some(option => option.slug === type)) return;
    this.catalogType = type;
    const group = catalogTypeGroup(type);
    const parent = this.categorias.find(category => category.slug === group);
    this.form.patchValue({
      productType: type,
      categoryId: parent?._id ?? group,
      subcategoryId: type,
    }, { emitEvent: false });
    this.form.markAsDirty();
  }

  private restoreCatalogType(): void {
    const explicit = this.form.get('productType')?.value;
    const subcategory = this.form.get('subcategoryId')?.value;
    const parentId = this.form.get('categoryId')?.value;
    const parent = this.categorias.find(category => category._id === parentId);
    const legacy = parent?.subcategories.find(item => item._id === subcategory);
    this.catalogType = this.catalogTypes.find(type => type.slug === explicit)?.slug ?? catalogTypeForSlug(explicit ?? '') ?? catalogTypeForSlug(legacy?.slug ?? subcategory ?? '') ?? '';
  }

  generateSlug(): void {
    const title = this.form.get('title')?.value || '';
    if (title && !this.isEditMode) {
      const slug = title
        .toLowerCase()
        .trim()
        .replace(/[^\w\s-]/g, '')
        .replace(/[\s_-]+/g, '-')
        .replace(/^-+|-+$/g, '');
      this.form.patchValue({ slug }, { emitEvent: false });
    }
  }

  saveProduct(): void {
    if (this.typesLoading || this.typeLoadError) {
      this.errorMessage = 'Recarga las categorías antes de guardar el producto.';
      return;
    }
    if (!this.isEditMode && !this.form.get('subcategoryId')?.value) {
      this.errorMessage = 'Selecciona el tipo de producto antes de publicar.';
      return;
    }
    const wasEditMode = this.isEditMode;
    this.loading = true;
    this.successMessage = '';
    this.errorMessage = '';

    const productData = this.buildProductPayload(true);

    this.prepareImagesForSave(productData)
      .pipe(
        switchMap((preparedProductData) =>
          this.isEditMode
            ? this.productsAdminService.updateProduct(this.productId!, preparedProductData)
            : this.productsAdminService.createProduct(preparedProductData)
        ),
        timeout(20000),
        finalize(() => {
          this.loading = false;
          this.cdr.detectChanges();
        }),
        takeUntil(this.destroy$)
      )
      .subscribe({
      next: (result: any) => {
        if (!result) {
          this.errorMessage = this.isEditMode
            ? 'No se pudo actualizar el producto. Verifica tu sesion y vuelve a intentar.'
            : 'No se pudo crear el producto. Verifica tu sesion y vuelve a intentar.';
          this.cdr.detectChanges();
          return;
        }

        const savedId = String(result._id ?? '').trim();
        if (!wasEditMode && !savedId) {
          this.errorMessage = 'No se pudo crear el producto. Verifica tu sesion y vuelve a intentar.';
          this.cdr.detectChanges();
          return;
        }

        const visibility = productData.published ? 'publico' : 'privado';
        this.successMessage = wasEditMode
          ? `Producto actualizado como ${visibility}`
          : `Producto creado como ${visibility}`;
        if (!wasEditMode) {
          this.keepCreatedProductOpen(savedId);
        }
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.errorMessage = getCatalogSaveErrorMessage(err, 'Error al guardar el producto');
        this.cdr.detectChanges();
      }
    });
  }

  saveDraft(): void {
    if (this.typesLoading || this.typeLoadError) {
      this.errorMessage = 'Recarga las categorías antes de guardar el producto.';
      return;
    }
    if (this.form.get('title')?.invalid || this.form.get('slug')?.invalid) {
      alert('Por favor, completa al menos el título y el slug');
      return;
    }

    const wasEditMode = this.isEditMode;
    this.loading = true;
    this.successMessage = '';
    this.errorMessage = '';

    const productData = this.buildProductPayload(false);

    this.prepareImagesForSave(productData)
      .pipe(
        switchMap((preparedProductData) =>
          this.isEditMode
            ? this.productsAdminService.updateProduct(this.productId!, preparedProductData)
            : this.productsAdminService.createProduct(preparedProductData)
        ),
        timeout(20000),
        finalize(() => {
          this.loading = false;
          this.cdr.detectChanges();
        }),
        takeUntil(this.destroy$)
      )
      .subscribe({
      next: (result: any) => {
        if (!result) {
          this.errorMessage = this.isEditMode
            ? 'No se pudo actualizar el producto. Verifica tu sesion y vuelve a intentar.'
            : 'No se pudo crear el producto. Verifica tu sesion y vuelve a intentar.';
          this.cdr.detectChanges();
          return;
        }

        const savedId = String(result._id ?? '').trim();
        if (!wasEditMode && !savedId) {
          this.errorMessage = 'No se pudo crear el producto. Verifica tu sesion y vuelve a intentar.';
          this.cdr.detectChanges();
          return;
        }

        this.successMessage = 'Producto guardado como privado';
        if (!wasEditMode) {
          this.keepCreatedProductOpen(savedId);
        }
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.errorMessage = getCatalogSaveErrorMessage(err, 'Error al guardar el producto privado');
        this.cdr.detectChanges();
      }
    });
  }

  private keepCreatedProductOpen(savedId: string): void {
    this.productId = savedId;
    this.isEditMode = true;
    this.router.navigate([adminUrl('products'), savedId, 'edit']);
  }

  addGalleryImage(): void {
    if (this.newGalleryImage.trim()) {
      this.galleryImages.push(this.newGalleryImage);
      this.newGalleryImage = '';
    }
  }

  onMainImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      if (!isSupportedCatalogImageFile(file)) {
        this.errorMessage = 'Formato no permitido. Usa JPG, JPEG, PNG, GIF o WebP.';
        input.value = '';
        this.cdr.detectChanges();
        return;
      }

      const reader = new FileReader();
      reader.onload = (e: ProgressEvent<FileReader>) => {
        const result = e.target?.result as string;
        const imageControl = this.form.get('image');
        this.selectedMainImageFile = file;
        imageControl?.setValue(result);
        imageControl?.markAsDirty();
        imageControl?.markAsTouched();
        imageControl?.updateValueAndValidity();
        this.errorMessage = '';
        this.cdr.detectChanges();
      };
      reader.readAsDataURL(file);
    }
  }

  onGalleryImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = input.files;
    if (files) {
      Array.from(files).forEach((file) => {
        if (!isSupportedCatalogImageFile(file)) {
          this.errorMessage = 'Una o mas imagenes tienen un formato no permitido. Usa JPG, JPEG, PNG, GIF o WebP.';
          return;
        }

        const reader = new FileReader();
        reader.onload = (e: ProgressEvent<FileReader>) => {
          const result = e.target?.result as string;
          this.selectedGalleryImageFiles.set(result, file);
          this.galleryImages.push(result);
          this.errorMessage = '';
          this.cdr.detectChanges();
        };
        reader.readAsDataURL(file);
      });
      input.value = '';
    }
  }

  removeGalleryImage(index: number): void {
    const removedImage = this.galleryImages[index];
    if (removedImage) {
      this.selectedGalleryImageFiles.delete(removedImage);
    }
    this.galleryImages.splice(index, 1);
  }

  getSelectedProductType(): ProductType | undefined {
    const typeId = this.form.get('productType')?.value;
    if (this.catalogTypes.some(type => type.slug === typeId)) {
      const family = typeId === 'case' ? 'gabinete' : catalogTypeGroup(typeId) === 'perifericos' ? 'periferico' : 'componente';
      return this.productTypes.find(type => type.id === family);
    }
    return this.productTypes.find(t => t.id === typeId);
  }

  shouldShowSpec(specId: string): boolean {
    const selectedType = this.getSelectedProductType();
    return selectedType?.specs.includes(specId) || false;
  }

  getControl(controlName: string) {
    return this.form.get(controlName);
  }

  onImageError(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (img) {
      img.src = 'https://via.placeholder.com/400x400?text=Imagen+No+Disponible';
    }
  }

  private resolveSelectedCategorySlug(): Product['category'] {
    const type = this.form.get('productType')?.value;
    if (this.catalogTypes.some(option => option.slug === type)) return catalogTypeGroup(type);
    const categoryId = this.form.get('categoryId')?.value;
    const category = this.categorias.find((item) => item._id === categoryId);
    const slug = category?.slug || categoryId;

    switch (slug) {
      case 'paquetes':
      case 'ensambles':
      case 'assembled':
        return 'paquetes';
      case 'perifericos':
      case 'peripheral':
        return 'perifericos';
      case 'componentes':
      case 'component':
        return 'componentes';
      default:
        return this.isEditMode && this.loadedCategory
          ? this.loadedCategory
          : 'componentes';
    }
  }

  private prepareImagesForSave<T extends { image: string; gallery: string[] }>(data: T) {
    return prepareCatalogImagesForSave(
      data,
      this.selectedMainImageFile,
      this.selectedGalleryImageFiles,
      (file) => this.productsAdminService.uploadProductImage(file)
    );
  }

  private buildProductPayload(published: boolean) {
    const rawValue = {
      ...this.form.value,
      ...this.form.getRawValue(),
    };
    const fallbackName = `Producto ${Date.now()}`;
    const title = asTrimmedText(rawValue.title) || fallbackName;
    const slug = normalizeCatalogSlug(asTrimmedText(rawValue.slug) || title) || `producto-${Date.now()}`;

    return {
      ...rawValue,
      title,
      slug,
      description: asTrimmedText(rawValue.description),
      image: asTrimmedText(rawValue.image) || 'https://via.placeholder.com/600x400?text=Producto',
      brandId: this.brands.find(brand => brandMatches(brand, String(rawValue.brand ?? '')))?.id ?? '',
      category: this.resolveSelectedCategorySlug(),
      published,
      gallery: this.galleryImages,
      keywords: this.parseKeywords(rawValue.keywords),
    };
  }

  private parseKeywords(value: unknown): string[] {
    if (Array.isArray(value)) {
      return value.map((item) => asTrimmedText(item)).filter(Boolean);
    }

    return asTrimmedText(value)
      .split(',')
      .map((keyword) => keyword.trim())
      .filter(Boolean);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
