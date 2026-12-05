import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HomeEvent } from '../services/home-content.service';

@Component({
  selector: 'app-home-events-section',
  standalone: true,
  imports: [RouterLink],
  template: `
    <section class="events-section" aria-labelledby="home-events-title">
      <div class="events-inner">
        <header>
          <p class="eyebrow">Conecta con la comunidad</p>
          <h2 id="home-events-title">Próximos eventos</h2>
        </header>
        <div class="events-grid">
          @for (event of events; track event.id) {
            <article class="event-card">
              @if (event.imageUrl) {
                <img class="event-image" [src]="event.imageUrl" alt="" loading="lazy" decoding="async" (error)="$any($event.target).hidden = true" />
              }
              <div class="event-body">
              <div class="event-date">
                <span>{{ event.day }}</span>
                <span>{{ event.month }}</span>
              </div>
              <div class="event-content">
                <h3>{{ event.title }}</h3>
                <p>{{ event.description }}</p>
                @if (isExternalLink(event.link)) {
                  <a [href]="event.link.trim()" [attr.aria-label]="event.title">{{ event.ctaText || 'Ver evento' }} <span aria-hidden="true">↗</span></a>
                } @else {
                  <a [routerLink]="event.link.trim() || '/contacto'" [attr.aria-label]="event.title">{{ event.ctaText || 'Ver evento' }} <span aria-hidden="true">↗</span></a>
                }
              </div>
              </div>
            </article>
          }
        </div>
      </div>
    </section>
  `,
  styleUrl: './home-events-section.component.css',
})
export class HomeEventsSectionComponent {
  @Input({ required: true }) events: HomeEvent[] = [];

  isExternalLink(link: string): boolean {
    return /^(https?:)?\/\//i.test(link.trim());
  }
}
