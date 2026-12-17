import { createHomeCms } from './services/home-cms.spec';
import { ChangeDetectorRef } from '@angular/core';
import { of, Subject, throwError } from 'rxjs';
import { AdminHomeContentComponent } from './admin-home-content.component';
import { HomeContentService } from './services/home-content.service';
import { DirectusApiService } from '../../core/services/directus-api.service';

describe('Home banner file selection', () => {
  let component: AdminHomeContentComponent;
  let api: jasmine.SpyObj<DirectusApiService>;
  let service: HomeContentService;
  const selection = (type: string) => ({ target: { files: [new File(['media'], 'banner', { type })], value: 'selected' } } as unknown as Event);

  beforeEach(() => {
    localStorage.clear();
    service = new HomeContentService(createHomeCms());
    api = jasmine.createSpyObj('DirectusApiService', ['uploadFile', 'assetUrl']);
    api.uploadFile.and.returnValue(of({ data: { id: 'media' } } as any));
    api.assetUrl.and.returnValue('https://cms.example/assets/media');
    component = new AdminHomeContentComponent(service, jasmine.createSpyObj<ChangeDetectorRef>('cdr', ['detectChanges']), api);
    component.ngOnInit();
  });
  afterEach(() => { component.ngOnDestroy(); localStorage.clear(); });

  for (const target of ['hero', 'banners'] as const) {
    for (const type of ['image/png', 'image/gif', 'video/mp4']) {
      it(`uploads and persists ${type} for ${target}`, async () => {
        await component.selectMedia(selection(type), target);
        component.bannerEditor.title = 'Promotion';
        expect(api.uploadFile).not.toHaveBeenCalled();
        await (target === 'hero' ? component.saveHeroBanner() : component.saveBanner());
        const saved = target === 'hero' ? component.settings.heroBanners.at(-1)! : component.settings.banners.at(-1)!;
        expect(saved.mediaType).toBe(type);
        expect((saved as any).src || (saved as any).imageUrl).toBe('https://cms.example/assets/media');
        expect(api.uploadFile).toHaveBeenCalledWith(jasmine.any(File), 'banner', { auth: true });
      });
    }
  }
  it('preserves the previous media and exposes upload failure', async () => {
    component.heroBannerEditor.src = 'existing.png';
    api.uploadFile.and.returnValue(throwError(() => new Error('offline')));
    await component.selectMedia(selection('video/mp4'), 'hero');
    await component.saveHeroBanner();
    expect(component.heroBannerEditor.src).toBe('existing.png');
    expect(component.mediaError).toBeTruthy();
    expect(component.uploading).toBeFalse();
  });
  for (const target of ['hero', 'banners'] as const) {
    it(`discards selections without uploading for ${target}`, async () => {
      await component.selectMedia(selection('image/png'), target);
      await component.selectMedia(selection('image/gif'), target);
      target === 'hero' ? component.newHeroBanner() : component.newBanner();
      component.bannerEditor.title = 'Promotion';
      await (target === 'hero' ? component.saveHeroBanner() : component.saveBanner());
      expect(api.uploadFile).not.toHaveBeenCalled();
    });
  }
  it('retries a failed upload with the same selection', async () => {
    await component.selectMedia(selection('video/mp4'), 'hero');
    api.uploadFile.and.returnValue(throwError(() => new Error('offline')));
    await component.saveHeroBanner();
    api.uploadFile.and.returnValue(of({ data: { id: 'media' } } as any));
    await component.saveHeroBanner();
    expect(api.uploadFile).toHaveBeenCalledTimes(2);
    expect(component.settings.heroBanners.at(-1)!.src).toBe('https://cms.example/assets/media');
  });
  it('releases local previews on replacement, reset and destruction', () => {
    const revoke = spyOn(URL, 'revokeObjectURL').and.callThrough();
    component.selectMedia(selection('image/png'), 'hero');
    const first = component.pendingMedia.hero!.url;
    component.selectMedia(selection('image/gif'), 'hero');
    expect(revoke).toHaveBeenCalledWith(first);
    const second = component.pendingMedia.hero!.url;
    component.newHeroBanner();
    expect(revoke).toHaveBeenCalledWith(second);
    component.selectMedia(selection('video/mp4'), 'banners');
    const third = component.pendingMedia.banners!.url;
    component.ngOnDestroy();
    expect(revoke).toHaveBeenCalledWith(third);
    expect(api.uploadFile).not.toHaveBeenCalled();
  });
  it('rejects unsupported files without uploading', async () => {
    await component.selectMedia(selection('application/pdf'), 'hero');
    expect(api.uploadFile).not.toHaveBeenCalled();
    expect(component.mediaError).toBeTruthy();
  });
  it('blocks saving while upload is pending', async () => {
    const pending = new Subject<any>();
    api.uploadFile.and.returnValue(pending);
    component.heroBannerEditor.src = 'existing.png';
    const save = spyOn(service, 'saveSettings').and.callThrough();
    await component.selectMedia(selection('video/mp4'), 'hero');
    const upload = component.saveHeroBanner();
    await component.saveHeroBanner();
    expect(save).not.toHaveBeenCalled();
    pending.next({ data: { id: 'media' } });
    pending.complete();
    await upload;
  });

  it('toggles each banner independently even with matching titles', async () => {
    for (const src of ['one.png', 'two.png']) {
      component.bannerEditor.title = 'Promo';
      component.bannerEditor.imageUrl = src;
      await component.saveBanner();
    }
    component.heroBannerEditor.src = 'top.png';
    await component.saveHeroBanner();
    const first = component.settings.banners[0];
    component.editBanner(first);
    component.toggleBanner('banners', first.id);
    expect(component.bannerEditor.active).toBeFalse();
    expect(component.settings.banners.map(b => b.active)).toEqual([false, true]);
    component.toggleBanner('heroBanners', component.settings.heroBanners[0].id);
    component.toggleBanner('banners', first.id);
    expect(component.settings.heroBanners[0].active).toBeFalse();
    expect(component.settings.banners.map(b => b.active)).toEqual([true, true]);
  });
});
