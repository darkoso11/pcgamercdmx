import { createHomeCms } from './services/home-cms.spec';
import { ChangeDetectorRef } from '@angular/core';
import { of, throwError } from 'rxjs';
import { AdminHomeContentComponent } from './admin-home-content.component';
import { HomeContentService } from './services/home-content.service';

describe('Optional event image', () => {
  let component: AdminHomeContentComponent;
  let api: any;
  const select = (type = 'image/png') => ({ target: { files: [new File(['image'], 'event.png', { type })], value: '' } } as unknown as Event);
  beforeEach(() => {
    localStorage.removeItem('pcgamer.home.content');
    api = jasmine.createSpyObj('api', ['uploadFile', 'assetUrl']);
    api.uploadFile.and.returnValue(of({ data: { id: 'image' } }));
    api.assetUrl.and.returnValue('https://cms.example/assets/image');
    component = new AdminHomeContentComponent(new HomeContentService(createHomeCms()), jasmine.createSpyObj<ChangeDetectorRef>('cdr', ['detectChanges']), api);
    component.ngOnInit();
    component.eventEditor.title = 'Evento'; component.eventEditor.day = '12';
  });
  afterEach(() => { component.ngOnDestroy(); localStorage.removeItem('pcgamer.home.content'); });
  it('saves without an image or upload', async () => {
    await component.saveEvent();
    expect(component.settings.events.length).toBe(1);
    expect(api.uploadFile).not.toHaveBeenCalled();
  });
  it('uploads only on save and persists the image', async () => {
    component.selectMedia(select(), 'events');
    expect(api.uploadFile).not.toHaveBeenCalled();
    await component.saveEvent();
    expect(api.uploadFile).toHaveBeenCalledTimes(1);
    expect(component.settings.events[0].imageUrl).toBe('https://cms.example/assets/image');
  });
  it('rejects videos for events', () => {
    component.selectMedia(select('video/mp4'), 'events');
    expect(component.mediaError).toBeTruthy();
  });
  it('preserves the form and previous image when upload fails', async () => {
    component.eventEditor.imageUrl = 'existing.png';
    api.uploadFile.and.returnValue(throwError(() => new Error('offline')));
    component.selectMedia(select(), 'events');
    await component.saveEvent();
    expect(component.mediaError).toBeTruthy();
    expect(component.eventEditor.imageUrl).toBe('existing.png');
    expect(component.settings.events).toEqual([]);
  });
  it('removes an optional image and revokes its preview', async () => {
    component.selectMedia(select(), 'events');
    const revoke = spyOn(URL, 'revokeObjectURL').and.callThrough();
    component.removeEventImage();
    expect(revoke).toHaveBeenCalled();
    await component.saveEvent();
    expect(component.settings.events[0].imageUrl).toBeUndefined();
    expect(api.uploadFile).not.toHaveBeenCalled();
  });

});
