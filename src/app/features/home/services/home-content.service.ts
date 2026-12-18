import { DirectusApiService } from '../../../core/services/directus-api.service';
import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, catchError, switchMap, tap, map, of, throwError } from 'rxjs';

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
  heroBanners: [],
  banners: [],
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

type BannerSettings = Pick<HomeContentSettings, 'heroBanners' | 'banners'>;

function bannerSettings({ heroBanners, banners }: HomeContentSettings): BannerSettings {
  return { heroBanners, banners };
}

// JSON columns can return object keys in a different order after a save.
function bannerSnapshot(value: BannerSettings): string {
  return JSON.stringify(value, (_, item) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]))
      : item
  );
}

@Injectable({
  providedIn: 'root',
})
export class HomeContentService {
  private readonly settingsSubject = new BehaviorSubject<HomeContentSettings>(
    this.loadSettings()
  );

  constructor(private readonly api: DirectusApiService) {}

  private readBanners(editor: boolean): Observable<BannerSettings> {
    const fields = editor ? 'editor' : 'published';
    return this.api.readItem<Record<string, BannerSettings>>(
      'pc_home_banners', 1, { fields }, { auth: editor }
    ).pipe(map(({ data }) => {
      const value = data[fields];
      if (!Array.isArray(value?.heroBanners) || !Array.isArray(value?.banners)) {
        throw new Error('Configuración de banners incompleta');
      }
      return bannerSettings(this.normalizeSettings({ ...DEFAULT_HOME_CONTENT_SETTINGS, ...value }));
    }));
  }

  getSettings(editor = false): Observable<HomeContentSettings> {
    return this.readBanners(editor).pipe(
      catchError(error => editor ? throwError(() => error) : of(bannerSettings(DEFAULT_HOME_CONTENT_SETTINGS))),
      tap(value => this.settingsSubject.next({ ...this.loadSettings(), ...value })),
      switchMap(() => this.settingsSubject.asObservable())
    );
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
      const current = this.settingsSubject.value;
      const editor = bannerSettings(next);
      const previous = bannerSnapshot(bannerSettings(current));
      if (bannerSnapshot(editor) !== previous) {
        const published = {
          heroBanners: editor.heroBanners.filter(b => b.active),
          banners: editor.banners.filter(b => b.active),
        };
        return this.readBanners(true).pipe(
          switchMap(latest => {
            if (bannerSnapshot(latest) !== previous) {
              this.settingsSubject.next({ ...current, ...latest });
              throw new HomeContentConflictError();
            }
            return this.api.updateItem('pc_home_banners', 1, { editor, published }, { auth: true });
          }),
          map(() => next),
          tap(saved => {
            if (this.eventsChanged(saved)) this.writeStorage(saved);
            this.settingsSubject.next(saved);
          }),
          catchError(error => {
            this.settingsSubject.next(this.settingsSubject.value);
            return throwError(() => error);
          })
        );
      }
      if (this.eventsChanged(next)) this.writeStorage(next);
    } catch (error) {
      // Restore subscribers to the persisted state; a failed save is not an activation.
      this.settingsSubject.next(this.settingsSubject.value);
      return throwError(() => error);
    }
    this.settingsSubject.next(next);
    return of(next);
  }

  private eventsChanged(settings: HomeContentSettings): boolean {
    const current = this.settingsSubject.value;
    return current.showUpcomingEvents !== settings.showUpcomingEvents ||
      JSON.stringify(current.events) !== JSON.stringify(settings.events);
  }

  private assertCurrentSettings(): void {
    const latest = this.loadSettings();
    if (this.eventsChanged(latest)) {
      this.settingsSubject.next({ ...latest, ...bannerSettings(this.settingsSubject.value) });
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
      ).map((banner, index) => ({
        ...banner,
        id: banner.id || this.slugify(banner.alt || `hero-banner-${index + 1}`),
        sortOrder: Number(banner.sortOrder) || index + 1,
      })),
      banners: this.sortBanners(settings.banners ?? DEFAULT_HOME_CONTENT_SETTINGS.banners).map((banner, index) => ({
        ...banner,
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
    const stored = this.readStorage<HomeContentSettings>();
    return this.normalizeSettings({
      ...DEFAULT_HOME_CONTENT_SETTINGS,
      events: stored?.events ?? [],
      showUpcomingEvents: stored?.showUpcomingEvents === true,
    });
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
    localStorage.setItem(settingsKey, JSON.stringify({ events: value.events, showUpcomingEvents: value.showUpcomingEvents }));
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
