import { createHomeCms } from './home-cms.spec';
import { firstValueFrom } from 'rxjs';
import { HomeContentService, DEFAULT_HOME_CONTENT_SETTINGS, HomeEvent } from './home-content.service';

const event: HomeEvent = { id: 'real', day: '12', month: 'DIC', title: 'Encuentro', description: '', link: '/contacto', ctaText: 'Información', active: true };
describe('Home event visibility regressions', () => {
  beforeEach(() => localStorage.removeItem('pcgamer.home.content'));
  afterEach(() => localStorage.removeItem('pcgamer.home.content'));
  it('starts without sample events', async () => {
    const service = new HomeContentService(createHomeCms());
    expect(await firstValueFrom(service.getActiveEvents())).toEqual([]);
  });
  it('honors the global switch after a reload without losing individual status', async () => {
    const service = new HomeContentService(createHomeCms());
    service.saveSettings({ ...DEFAULT_HOME_CONTENT_SETTINGS, events: [event], showUpcomingEvents: false });
    const reloaded = new HomeContentService(createHomeCms());
    expect(await firstValueFrom(reloaded.getActiveEvents())).toEqual([]);
    expect((await firstValueFrom(reloaded.getSettings())).events[0].active).toBeTrue();
    reloaded.saveSettings({ ...DEFAULT_HOME_CONTENT_SETTINGS, events: [event], showUpcomingEvents: true });
    expect(await firstValueFrom(new HomeContentService(createHomeCms()).getActiveEvents())).toEqual([event]);
  });
  it('keeps individually disabled events hidden after reload', async () => {
    new HomeContentService(createHomeCms()).saveSettings({ ...DEFAULT_HOME_CONTENT_SETTINGS, showUpcomingEvents: true, events: [{ ...event, active: false }] });
    expect(await firstValueFrom(new HomeContentService(createHomeCms()).getActiveEvents())).toEqual([]);
  });
  it('does not treat string false as an activation', async () => {
    localStorage.setItem('pcgamer.home.content', JSON.stringify({ ...DEFAULT_HOME_CONTENT_SETTINGS, showUpcomingEvents: true, events: [{ ...event, active: 'false' }] }));
    expect(await firstValueFrom(new HomeContentService(createHomeCms()).getActiveEvents())).toEqual([]);
  });
  it('keeps missing, empty or unreadable settings free of sample events', async () => {
    for (const stored of ['{bad', '{}', JSON.stringify({ ...DEFAULT_HOME_CONTENT_SETTINGS, events: [] })]) {
      localStorage.setItem('pcgamer.home.content', stored);
      expect(await firstValueFrom(new HomeContentService(createHomeCms()).getActiveEvents())).toEqual([]);
    }
  });
  it('reports a failed save instead of pretending that deactivation persisted', async () => {
    const service = new HomeContentService(createHomeCms());
    service.saveSettings({ ...DEFAULT_HOME_CONTENT_SETTINGS, events: [event], showUpcomingEvents: true });
    spyOn(Storage.prototype, 'setItem').and.throwError('storage unavailable');
    await expectAsync(firstValueFrom(service.saveSettings({ ...DEFAULT_HOME_CONTENT_SETTINGS, events: [event], showUpcomingEvents: false }))).toBeRejected();
    expect((await firstValueFrom(service.getSettings())).showUpcomingEvents).toBeTrue();
  });

});
