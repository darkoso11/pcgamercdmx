import { CATALOG_TYPES, PERIPHERAL_CATALOG_TYPES } from './catalog-types';
import { normalizeCatalogText } from './catalog-filters';

// Presentation only: imported records can have opaque or incorrect CMS types.
// Never change category membership or public URLs based on a product title.
export function peripheralPresentationType(product: { title: string; subcategory?: string }): string {
  if (product.subcategory?.startsWith('type-')) return '';
  const title = normalizeCatalogText(product.title);
  if (/\b(cables?|adaptador(?:es)?|hub|splitter|aire comprimido|limpiador|limpieza|removedor de polvo|pasta termica)\b/.test(title)) return 'supplies';
  const explicit = product.subcategory ?? '';
  if (['cable', 'usb-hub', 'cleaning', 'thermal-paste'].includes(explicit)) return 'supplies';
  if (CATALOG_TYPES.some(type => type.slug === explicit)) {
    return PERIPHERAL_CATALOG_TYPES.has(explicit) ? (explicit === 'controller' ? 'gamepad' : explicit) : '';
  }
  if (/\b(mousepad|tapete)\b/.test(title)) return 'mousepad';
  if (/\b(teclado|keyboard|kit)\b/.test(title)) return 'keyboard';
  if (/\b(audifonos?|auriculares?|headset|diadema)\b/.test(title)) return 'headset';
  if (/\b(mouse|raton)\b/.test(title)) return 'mouse';
  if (/\b(gamepad|control|controlador|mando)\b/.test(title)) return 'gamepad';
  if (/\b(monitor)\b/.test(title)) return 'monitor';
  if (/\b(silla|chair)\b/.test(title)) return 'chair';
  if (/\b(bocina|altavoz|speaker)\b/.test(title)) return 'speaker';
  if (/\b(microfono|microphone)\b/.test(title)) return 'microphone';
  if (/\b(webcam|camara)\b/.test(title)) return 'camera';
  return '';
}

export function catalogPresentationPriority(product: { title: string; subcategory?: string }): number {
  const type = peripheralPresentationType(product);
  return type === 'supplies' ? 2 : type ? 0 : 1;
}
