import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, map, of, throwError } from 'rxjs';

export interface HomeBanner {
  mediaType?: string;
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  link: string;
  ctaText: string;
  badgeText: string;
  active: boolean;
  sortOrder: number;
}

export interface HomeHeroBanner {
  mediaType?: string;
  id: string;
  src: string;
  link: string;
  alt: string;
  active: boolean;
  sortOrder: number;
}

export interface HomeEvent {
  imageUrl?: string;
  id: string;
  day: string;
  month: string;
  title: string;
  description: string;
  link: string;
  ctaText: string;
  active: boolean;
}

export interface HomeContentSettings {
  heroBanners: HomeHeroBanner[];
  banners: HomeBanner[];
  showUpcomingEvents: boolean;
  events: HomeEvent[];
}

const settingsKey = 'pcgamer.home.content';

export const DEFAULT_HOME_CONTENT_SETTINGS: HomeContentSettings = {
  showUpcomingEvents: false,
  heroBanners: [
    {
      id: 'hero-hbjnkhgnm',
      src: 'assets/img/gabinetes/HBJNKHGNM.png',
      link: '/ensambles',
      alt: 'PC gamer con iluminacion RGB',
      active: true,
      sortOrder: 2,
    },
    {
      id: 'hero-product-section',
      src: 'assets/img/gabinetes/product-section-01.png',
      link: '/ensambles',
      alt: 'Gabinete gamer en showcase',
      active: true,
      sortOrder: 3,
    },
  ],
  banners: [
    {
      id: 'ensambles-personalizados',
      title: 'Ensambles Personalizados',
      description:
        'Construimos la PC de tus suenos con los mejores componentes y la maxima calidad.',
      imageUrl: 'assets/img/gabinetes/HBJNKHGNM.png',
      link: '/cotiza-tu-pc',
      ctaText: 'Personaliza tu PC',
      badgeText: 'POPULAR',
      active: true,
      sortOrder: 1,
    },
    {
      id: 'ofertas-especiales',
      title: 'Ofertas Especiales',
      description:
        'Aprovecha promociones exclusivas en productos seleccionados.',
      imageUrl: 'assets/img/gabinetes/product-section-01.png',
      link: '/productos',
      ctaText: 'Ver Ofertas',
      badgeText: 'OFERTA',
      active: true,
      sortOrder: 2,
    },
    {
      id: 'sorteos-mensuales',
      title: 'Sorteos Mensuales',
      description:
        'Participa en sorteos mensuales y gana componentes premium para tu setup.',
      imageUrl: 'assets/img/gabinetes/rog-hyperion-gr701.png',
      link: '/sorteos',
      ctaText: 'Participar Ahora',
      badgeText: 'SORTEO',
      active: true,
      sortOrder: 3,
    },
  ],
  events: [],
};

export class HomeContentConflictError extends Error {
  constructor() {
    super('La configuración cambió en otra pestaña. Se cargó el estado actual; revisa los cambios antes de guardar de nuevo.');
  }
}

export function visibleHomeEvents(settings: HomeContentSettings): HomeEvent[] {
  return settings.showUpcomingEvents ? settings.events.filter(event => event.active) : [];
}

export function publicHomeBanners(settings: HomeContentSettings): HomeBanner[] {
  const promotions = settings.banners.filter(banner => banner.active).sort((a, b) => a.sortOrder - b.sortOrder);
  const events = visibleHomeEvents(settings).map((event, index) => ({
    id: `event-${event.id}`,
    title: event.title,
    description: `${event.day} ${event.month} — ${event.description}`,
    imageUrl: event.imageUrl || '',
    link: event.link || '/contacto',
    ctaText: event.ctaText || 'Ver evento',
    badgeText: 'EVENTO',
    active: true,
    sortOrder: index,
  }));
  return [...events, ...promotions];
}

@Injectable({
  providedIn: 'root',
})
export class HomeContentService {
  private readonly settingsSubject = new BehaviorSubject<HomeContentSettings>(
    this.loadSettings()
  );

  getSettings(): Observable<HomeContentSettings> {
    return this.settingsSubject.asObservable();
  }

  getActiveBanners(): Observable<HomeBanner[]> {
    return this.getSettings().pipe(map(publicHomeBanners));
  }

  getActiveHeroBanners(): Observable<HomeHeroBanner[]> {
    return this.getSettings().pipe(
      map((settings) =>
        this.sortHeroBanners(settings.heroBanners).filter((banner) => banner.active)
      )
    );
  }

  getActiveEvents(): Observable<HomeEvent[]> {
    return this.getSettings().pipe(map(visibleHomeEvents));
  }

  saveSettings(settings: HomeContentSettings): Observable<HomeContentSettings> {
    const next = this.normalizeSettings(settings);
    try {
      this.assertCurrentSettings();
      this.writeStorage(next);
    } catch (error) {
      // Restore subscribers to the persisted state; a failed save is not an activation.
      this.settingsSubject.next(this.settingsSubject.value);
      return throwError(() => error);
    }
    this.settingsSubject.next(next);
    return of(next);
  }

  reset(): void {
    this.assertCurrentSettings();
    this.writeStorage(DEFAULT_HOME_CONTENT_SETTINGS);
    this.settingsSubject.next(DEFAULT_HOME_CONTENT_SETTINGS);
  }

  private assertCurrentSettings(): void {
    const latest = this.loadSettings();
    if (JSON.stringify(latest) !== JSON.stringify(this.settingsSubject.value)) {
      this.settingsSubject.next(latest);
      throw new HomeContentConflictError();
    }
  }

  private normalizeSettings(settings: HomeContentSettings): HomeContentSettings {
    return {
      ...DEFAULT_HOME_CONTENT_SETTINGS,
      ...settings,
      showUpcomingEvents: settings.showUpcomingEvents === true,
      heroBanners: this.sortHeroBanners(
        settings.heroBanners ?? DEFAULT_HOME_CONTENT_SETTINGS.heroBanners
      ).filter(banner => !banner.src.includes('Gabinete-NZXT-H9-Flow-01')).map((banner, index) => ({
        ...banner,
        id: banner.id || this.slugify(banner.alt || `hero-banner-${index + 1}`),
        sortOrder: Number(banner.sortOrder) || index + 1,
      })),
      banners: this.sortBanners(settings.banners ?? DEFAULT_HOME_CONTENT_SETTINGS.banners).map((banner, index) => ({
        ...banner,
        imageUrl: banner.imageUrl.includes('Gabinete-NZXT-H9-Flow-01')
          ? 'assets/img/gabinetes/HBJNKHGNM.png' : banner.imageUrl,
        id: banner.id || this.slugify(banner.title || `banner-${index + 1}`),
        sortOrder: Number(banner.sortOrder) || index + 1,
      })),
      events: (Array.isArray(settings.events) ? settings.events : []).map((event, index) => ({
        ...event,
        active: event.active === true,
        id: event.id || this.slugify(event.title || `evento-${index + 1}`),
      })),
    };
  }

  private sortBanners(banners: HomeBanner[]): HomeBanner[] {
    return [...banners].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  private sortHeroBanners(banners: HomeHeroBanner[]): HomeHeroBanner[] {
    return [...banners].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  private loadSettings(): HomeContentSettings {
    return this.normalizeSettings(
      this.readStorage<HomeContentSettings>() ?? DEFAULT_HOME_CONTENT_SETTINGS
    );
  }

  private readStorage<T>(): T | null {
    try {
      return typeof localStorage === 'undefined'
        ? null
        : JSON.parse(localStorage.getItem(settingsKey) || 'null');
    } catch {
      return null;
    }
  }

  private writeStorage(value: HomeContentSettings): void {
    if (typeof localStorage === 'undefined') {
      throw new Error('El almacenamiento del navegador no está disponible.');
    }
    localStorage.setItem(settingsKey, JSON.stringify(value));
  }

  private slugify(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase();
  }
}
