import { ChangeDetectorRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AdminHomeContentComponent } from './admin-home-content.component';
import { HomeEventsSectionComponent } from './components/home-events-section.component';
import { DEFAULT_HOME_CONTENT_SETTINGS, HomeContentService, HomeEvent } from './services/home-content.service';
const event: HomeEvent = { id: 'meeting', title: 'Encuentro', day: '12', month: 'DIC', description: '', link: '/contacto', ctaText: 'Ver', active: true };
describe('Event publishing fixes', () => {
  beforeEach(() => localStorage.removeItem('pcgamer.home.content'));
  afterEach(() => localStorage.removeItem('pcgamer.home.content'));
  it('rejects a stale tab save and refreshes its state without reactivating events', async () => {
    const first = new HomeContentService();
    first.saveSettings({ ...DEFAULT_HOME_CONTENT_SETTINGS, showUpcomingEvents: true, events: [event] });
    const second = new HomeContentService();
    const stale = await firstValueFrom(second.getSettings());
    first.saveSettings({ ...stale, showUpcomingEvents: false });
    await expectAsync(firstValueFrom(second.saveSettings({ ...stale, banners: [] }))).toBeRejected();
    expect((await firstValueFrom(second.getSettings())).showUpcomingEvents).toBeFalse();
    expect((await firstValueFrom(new HomeContentService().getSettings())).showUpcomingEvents).toBeFalse();
  });
  it('protects individual deactivation and allows retry after reviewing fresh settings', async () => {
    const first = new HomeContentService();
    first.saveSettings({ ...DEFAULT_HOME_CONTENT_SETTINGS, showUpcomingEvents: true, events: [event] });
    const second = new HomeContentService();
    const stale = await firstValueFrom(second.getSettings());
    first.saveSettings({ ...stale, events: [{ ...event, active: false }] });
    await expectAsync(firstValueFrom(second.saveSettings(stale))).toBeRejected();
    const fresh = await firstValueFrom(second.getSettings());
    await firstValueFrom(second.saveSettings({ ...fresh, banners: [] }));
    expect(await firstValueFrom(new HomeContentService().getActiveEvents())).toEqual([]);
  });
  it('creates independent events with equal titles and edits by identity', async () => {
    const component = new AdminHomeContentComponent(new HomeContentService(), jasmine.createSpyObj<ChangeDetectorRef>('cdr', ['detectChanges']), jasmine.createSpyObj('api', ['uploadFile']));
    component.ngOnInit();
    component.eventEditor = { ...event, id: '' };
    await component.saveEvent();
    component.eventEditor = { ...event, id: '', day: '20' };
    await component.saveEvent();
    expect(component.settings.events.length).toBe(2);
    expect(new Set(component.settings.events.map(e => e.id)).size).toBe(2);
    component.editEvent(component.settings.events[0]);
    component.eventEditor.title = 'Renombrado';
    await component.saveEvent();
    expect(component.settings.events.length).toBe(2);
    expect(component.settings.events[1].title).toBe('Encuentro');
    component.ngOnDestroy();
  });
  it('preserves external destinations', async () => {
    await TestBed.configureTestingModule({ imports: [HomeEventsSectionComponent], providers: [provideRouter([])] }).compileComponents();
    const fixture = TestBed.createComponent(HomeEventsSectionComponent);
    fixture.componentInstance.events = [{ ...event, link: 'https://example.com/registration' }];
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toBe('https://example.com/registration');
  });
  it('derives event banners only while both switches are active, without persisting duplicates', async () => {
    const service = new HomeContentService();
    const settings = { ...DEFAULT_HOME_CONTENT_SETTINGS, showUpcomingEvents: true, events: [event, { ...event, id: 'hidden', active: false }] };
    service.saveSettings(settings);
    const banners = await firstValueFrom(service.getActiveBanners());
    expect(banners.filter(b => b.id === 'event-meeting').length).toBe(1);
    expect(banners.some(b => b.id === 'event-hidden')).toBeFalse();
    expect((await firstValueFrom(service.getSettings())).banners.length).toBe(DEFAULT_HOME_CONTENT_SETTINGS.banners.length);
    service.saveSettings({ ...settings, showUpcomingEvents: false });
    expect((await firstValueFrom(service.getActiveBanners())).some(b => b.id === 'event-meeting')).toBeFalse();
    service.saveSettings({ ...settings, events: [{ ...event, active: false }] });
    expect((await firstValueFrom(service.getActiveBanners())).some(b => b.id === 'event-meeting')).toBeFalse();
  });
});
