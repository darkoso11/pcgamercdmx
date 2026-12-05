import { firstValueFrom } from 'rxjs';
import { CommunityService } from './community.service';
import { DEFAULT_COLLABORATORS } from './collaborators.data';

describe('Home collaborator rotation', () => {
  beforeEach(() => { localStorage.removeItem('pcgamer.community.collaborators'); sessionStorage.removeItem('pcgamer.community.rotation'); });
  afterEach(() => { localStorage.removeItem('pcgamer.community.collaborators'); sessionStorage.removeItem('pcgamer.community.rotation'); });
  it('changes the visible group on a fresh service instance and excludes drafts', async () => {
    localStorage.setItem('pcgamer.community.collaborators', JSON.stringify(DEFAULT_COLLABORATORS.map((item, index) => ({ ...item, published: index > 0 }))));
    const first = await firstValueFrom(new CommunityService().getFeaturedCollaborators(8));
    const second = await firstValueFrom(new CommunityService().getFeaturedCollaborators(8));
    expect(first.length).toBe(8);
    expect(new Set(first.map(item => item.id)).size).toBe(8);
    expect(second.map(item => item.id)).not.toEqual(first.map(item => item.id));
    expect([...first, ...second].some(item => item.id === DEFAULT_COLLABORATORS[0].id)).toBeFalse();
  });
  it('handles an empty or small pool without duplicates', async () => {
    localStorage.setItem('pcgamer.community.collaborators', '[]');
    expect(await firstValueFrom(new CommunityService().getFeaturedCollaborators(8))).toEqual([]);
    localStorage.setItem('pcgamer.community.collaborators', JSON.stringify(DEFAULT_COLLABORATORS.slice(0, 2)));
    expect((await firstValueFrom(new CommunityService().getFeaturedCollaborators(8))).length).toBe(2);
  });
});
