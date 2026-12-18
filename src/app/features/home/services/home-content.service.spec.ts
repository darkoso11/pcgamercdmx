import { createHomeCms } from './home-cms.spec';
import { firstValueFrom } from 'rxjs';
import {
  DEFAULT_HOME_CONTENT_SETTINGS,
  HomeContentService,
} from './home-content.service';

const promo = { id: 'first', title: 'Oferta', imageUrl: 'promo.png', description: '', link: '/', ctaText: '', badgeText: '', active: true, sortOrder: 1 };
const hero = { id: 'top', src: 'top.png', link: '/', alt: 'Top', active: true, sortOrder: 1 };

describe('HomeContentService', () => {
  let service: HomeContentService;

  beforeEach(() => {
    localStorage.clear();
    service = new HomeContentService(createHomeCms());
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('exposes only active banners for the public home', async () => {
    await firstValueFrom(service.saveSettings({
      ...DEFAULT_HOME_CONTENT_SETTINGS,
      banners: [
        { ...promo, active: false },
        { ...promo, id: 'second' },
      ],
    }));

    const banners = await firstValueFrom(service.getActiveBanners());

    expect(banners.length).toBe(1);
    expect(banners[0].id).toBe('second');
  });

  it('keeps hero carousel banners editable separately from promo banners', async () => {
    await firstValueFrom(service.saveSettings({
      ...DEFAULT_HOME_CONTENT_SETTINGS,
      heroBanners: [
        { ...hero, active: false },
        {
          id: 'hero-custom',
          src: 'assets/img/gabinetes/custom-hero.png',
          link: '/ensambles',
          alt: 'Hero custom',
          active: true,
          sortOrder: 2,
        },
      ],
    }));

    const heroBanners = await firstValueFrom(service.getActiveHeroBanners());
    const promoBanners = await firstValueFrom(service.getActiveBanners());

    expect(heroBanners.length).toBe(1);
    expect(heroBanners[0].id).toBe('hero-custom');
    expect(promoBanners.length).toBe(DEFAULT_HOME_CONTENT_SETTINGS.banners.length);
  });

  it('persists the events visibility switch and editable event data', async () => {
    await firstValueFrom(service.saveSettings({
      ...DEFAULT_HOME_CONTENT_SETTINGS,
      showUpcomingEvents: false,
      events: [
        {
          id: 'lan-party',
          day: '18',
          month: 'AGO',
          title: 'LAN Party',
          description: 'Noche de pruebas y upgrades',
          link: '/contacto',
          ctaText: 'Reservar lugar',
          active: true,
        },
      ],
    }));

    const settings = await firstValueFrom(service.getSettings());
    const events = await firstValueFrom(service.getActiveEvents());

    expect(settings.showUpcomingEvents).toBeFalse();
    expect(events).toEqual([]);
    expect(settings.events[0].title).toBe('LAN Party');
  });

  it('publishes edits to a new session and keeps disabled entries private', async () => {
    const api = createHomeCms();
    const admin = new HomeContentService(api);
    const initial = await firstValueFrom(admin.getSettings(true));
    await firstValueFrom(admin.saveSettings({ ...initial, heroBanners: [hero], banners: [promo] }));
    const edited = { ...promo, title: 'Nueva oferta', imageUrl: 'nuevo.png' };
    await firstValueFrom(admin.saveSettings({ ...initial, heroBanners: [{ ...hero, active: false }], banners: [edited] }));
    localStorage.clear();
    const visitor = await firstValueFrom(new HomeContentService(api).getSettings());
    expect(visitor.banners).toEqual([edited]);
    expect(visitor.heroBanners).toEqual([]);
    const reopened = await firstValueFrom(new HomeContentService(api).getSettings(true));
    expect(reopened.heroBanners[0].active).toBeFalse();
    expect(api.readItem).toHaveBeenCalledWith('pc_home_banners', 1, { fields: 'published' }, { auth: false });
  });
});
