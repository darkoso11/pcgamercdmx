import { ImageItem } from '../gallery/gallery.service';

/** Prefer images not displayed on the previous visit, then shuffle the rest. */
export function selectCaseImages(images: ImageItem[], previous: string[]): ImageItem[] {
  const seen = new Set<string>();
  const candidates = images.filter(image => {
    if (!image.published || image.category.trim().toLowerCase() !== 'gabinetes' || !image.src || seen.has(image.src)) return false;
    seen.add(image.src);
    return true;
  });
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const ordered = [...candidates.filter(i => !previous.includes(i.src)), ...candidates.filter(i => previous.includes(i.src))];
  if (ordered.length > 1 && ordered[0].src === previous[0]) ordered.push(ordered.shift()!);
  return ordered.slice(0, 9);
}
