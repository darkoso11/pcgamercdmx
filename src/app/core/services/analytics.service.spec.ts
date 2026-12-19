import { AnalyticsService } from './seo.service';
import { environment } from '../../../environments/environment';

describe('Analytics head tag', () => {
  const originalId = environment.marketing.googleAnalyticsId;
  afterEach(() => { environment.marketing.googleAnalyticsId = originalId; });

  it('includes the tag during prerender and does not duplicate it on hydration', () => {
    environment.marketing.googleAnalyticsId = 'G-Z7TJJK7LNW';
    const doc = document.implementation.createHTMLDocument('Landing');
    new AnalyticsService(doc).init();
    expect(doc.head.querySelectorAll('script[src*="googletagmanager.com/gtag/js"]').length).toBe(1);
    new AnalyticsService(doc).init();
    expect(doc.head.querySelectorAll('script[src*="googletagmanager.com/gtag/js"]').length).toBe(1);
    expect(doc.head.querySelectorAll('script:not([src])').length).toBe(1);
    expect(doc.querySelector<HTMLScriptElement>('#google-tag-loader')?.src)
      .toBe('https://www.googletagmanager.com/gtag/js?id=G-Z7TJJK7LNW');
    expect(doc.head.textContent).toContain("gtag('config', 'G-Z7TJJK7LNW')");
  });

  it('keeps local development untracked when no ID is configured', () => {
    environment.marketing.googleAnalyticsId = '';
    const doc = document.implementation.createHTMLDocument('Development');
    new AnalyticsService(doc).init();
    expect(doc.head.querySelector('script')).toBeNull();
  });
});
