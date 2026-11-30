import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HeroSliderComponent } from './hero-slider/hero-slider.component';
import { BannersSliderComponent } from './banners-slider/banners-slider.component';
import { environment } from '../../../../environments/environment';

describe('Banner media templates', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  for (const { kind, link } of [{ kind: 'hero', link: '' }, { kind: 'hero', link: '/ensambles' }, { kind: 'hero', link: 'https://example.com' }, { kind: 'large', link: '' }]) {
    it(`renders muted looping video and untransformed GIF in the ${kind} banner (${link || "no link"})`, () => {
      const source = `${environment.directus.url}/assets/banner-media`;
      const fixture = kind === 'hero'
        ? TestBed.createComponent(HeroSliderComponent)
        : TestBed.createComponent(BannersSliderComponent);
      const component = fixture.componentInstance;
      const media = { link, src: source, imageUrl: source, title: 'Promotion', mediaType: 'video/mp4' };
      if (component instanceof HeroSliderComponent) {
        component.options = { autoplay: false };
        component.items = [media];
      } else {
        component.autoPlay = false;
        component.banners = [media];
      }
      fixture.detectChanges();
      const video: HTMLVideoElement = fixture.nativeElement.querySelector('video');
      expect(video).toBeTruthy();
      if (kind === 'hero' && link) {
        expect(video.closest('a')?.getAttribute('href')).toBe(link);
      }
      expect(video.muted).toBeTrue();
      expect(video.autoplay).toBeTrue();
      expect(video.loop).toBeTrue();
      expect(video.getAttribute('src')).toBe(source);
      expect(fixture.nativeElement.querySelector('img')).toBeNull();

      media.mediaType = 'image/gif';
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('video')).toBeNull();
      expect(fixture.nativeElement.querySelector('img').getAttribute('src')).toBe(source);
      fixture.destroy();
    });
  }
});
