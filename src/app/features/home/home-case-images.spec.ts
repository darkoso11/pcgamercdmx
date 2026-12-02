import { selectCaseImages } from './home-case-images';
import { emptyGalleryImage } from '../gallery/gallery.service';

describe('Home case gallery selection', () => {
  const images = Array.from({ length: 12 }, (_, id) => ({ ...emptyGalleryImage(), id, src: `image-${id}`, category: 'gabinetes', published: true }));
  it('selects nine distinct published case images without changing the gallery', () => {
    const input = [...images, { ...images[0], src: 'draft', published: false }, { ...images[0], src: 'other', category: 'ensambles' }];
    const result = selectCaseImages(input, []);
    expect(result.length).toBe(9);
    expect(new Set(result.map(i => i.src)).size).toBe(9);
    expect(result.every(i => i.published && i.category === 'gabinetes')).toBeTrue();
    expect(input[0]).toBe(images[0]);
  });
  it('includes previously unseen images on the next visit', () => {
    const previous = images.slice(0, 9).map(i => i.src);
    const result = selectCaseImages(images, previous);
    expect(result.slice(0, 3).every(i => !previous.includes(i.src))).toBeTrue();
  });
  it('changes the leading image even when all images fit', () => {
    spyOn(Math, 'random').and.returnValue(0.999);
    const result = selectCaseImages(images.slice(0, 3), images.slice(0, 3).map(i => i.src));
    expect(result[0].src).not.toBe(images[0].src);
    expect(result.length).toBe(3);
  });
  it('handles empty data and duplicate images', () => {
    expect(selectCaseImages([], [])).toEqual([]);
    expect(selectCaseImages([images[0], images[0]], []).length).toBe(1);
  });
});
