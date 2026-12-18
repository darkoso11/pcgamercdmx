import { createHomeCms } from './services/home-cms.spec';
import { ChangeDetectorRef } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AdminHomeContentComponent } from './admin-home-content.component';
import { HomeContentService } from './services/home-content.service';
import { DirectusApiService } from '../../core/services/directus-api.service';

describe('Admin event activation', () => {
  let component: AdminHomeContentComponent;
  beforeEach(() => {
    localStorage.removeItem('pcgamer.home.content');
    component = new AdminHomeContentComponent(new HomeContentService(createHomeCms()), jasmine.createSpyObj<ChangeDetectorRef>('cdr', ['detectChanges']), jasmine.createSpyObj<DirectusApiService>('api', ['uploadFile']));
    component.ngOnInit();
  });
  afterEach(() => { component.ngOnDestroy(); localStorage.removeItem('pcgamer.home.content'); });
  it('creates drafts until explicitly activated', () => {
    expect(component.eventEditor.active).toBeFalse();
  });
  it('persists global and individual toggles across reloads and unrelated saves', async () => {
    component.eventEditor = { id: 'meeting', day: '12', month: 'DIC', title: 'Encuentro', description: '', link: '/contacto', ctaText: 'Ver', active: true };
    component.saveEvent();
    component.toggleUpcomingEvents();
    expect((await firstValueFrom(new HomeContentService(createHomeCms()).getActiveEvents())).length).toBe(1);
    component.editEvent(component.settings.events[0]);
    component.eventEditor.active = false;
    component.saveEvent();
    component.saveSettings();
    expect(await firstValueFrom(new HomeContentService(createHomeCms()).getActiveEvents())).toEqual([]);
    component.editEvent(component.settings.events[0]);
    component.eventEditor.active = true;
    component.saveEvent();
    component.toggleUpcomingEvents();
    expect(await firstValueFrom(new HomeContentService(createHomeCms()).getActiveEvents())).toEqual([]);
    component.toggleUpcomingEvents();
    expect((await firstValueFrom(new HomeContentService(createHomeCms()).getActiveEvents())).length).toBe(1);
  });
  it('shows save errors and preserves an unsaved event for retry', () => {
    component.eventEditor = { id: 'retry', day: '12', month: 'DIC', title: 'Encuentro', description: '', link: '/contacto', ctaText: 'Ver', active: true };
    spyOn(Storage.prototype, 'setItem').and.throwError('unavailable');
    component.saveEvent();
    expect(component.saveError).toContain('No se pudieron guardar');
    expect(component.eventEditor.title).toBe('Encuentro');
    expect(component.settings.events).toEqual([]);
  });

});
