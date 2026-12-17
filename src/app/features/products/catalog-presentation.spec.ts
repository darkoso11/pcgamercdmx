import { peripheralPresentationType, catalogPresentationPriority } from './catalog-presentation';

describe('Catalog presentation', () => {
  it('excludes supplies even when their titles mention a prominent peripheral', () => {
    for (const title of ['CABLE PARA MOUSE', 'ADAPTADOR PARA AUDÍFONOS', 'AIRE COMPRIMIDO AIR MAX', 'PASTA TÉRMICA']) {
      expect(peripheralPresentationType({ title, subcategory: 'mouse' })).toBe('supplies');
    }
  });
  it('recognizes important peripherals without turning unknown products into mice', () => {
    expect(peripheralPresentationType({ title: 'DIADEMA REDRAGON ZEUS', subcategory: '42' })).toBe('headset');
    expect(peripheralPresentationType({ title: 'GAMEPAD REDRAGON' })).toBe('gamepad');
    expect(peripheralPresentationType({ title: 'Producto sin clasificar' })).toBe('');
    expect(peripheralPresentationType({ title: 'Mousepad gamer' })).toBe('mousepad');
  });
  it('puts peripherals before unknown products and supplies', () => {
    const titles = ['CABLE HDMI', 'Producto', 'TECLADO GAMER'];
    expect(titles.sort((a, b) => catalogPresentationPriority({ title: a }) - catalogPresentationPriority({ title: b })))
      .toEqual(['TECLADO GAMER', 'Producto', 'CABLE HDMI']);
  });
});
