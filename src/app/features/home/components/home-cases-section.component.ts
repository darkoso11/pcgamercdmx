import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ChangeDetectorRef, Component, Inject, OnDestroy, OnInit, PLATFORM_ID } from '@angular/core';
import { RouterModule } from '@angular/router';
import { Subscription } from 'rxjs';
import { GalleryService, ImageItem } from '../../gallery/gallery.service';
import { selectCaseImages } from '../home-case-images';

@Component({
  selector: 'app-home-cases-section',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './home-cases-section.component.html',
  styleUrls: ['./home-cases-section.component.css'],
})
export class HomeCasesSectionComponent implements OnInit, OnDestroy {
  images: ImageItem[] = [];
  private subscription?: Subscription;
  private static previous: string[] = [];
  private readonly storageKey = 'home-case-images';

  constructor(private gallery: GalleryService, private cdr: ChangeDetectorRef,
    @Inject(PLATFORM_ID) private platformId: object) {}

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    let previous = HomeCasesSectionComponent.previous;
    try {
      const saved: unknown = JSON.parse(sessionStorage.getItem(this.storageKey) || 'null');
      if (Array.isArray(saved) && saved.every(item => typeof item === 'string')) previous = saved;
    } catch { /* In-memory history also works when browser storage is unavailable. */ }
    this.subscription = this.gallery.getImages().subscribe({
      next: images => {
        this.images = selectCaseImages(images, previous);
        if (this.images.length) {
          HomeCasesSectionComponent.previous = this.images.map(image => image.src);
          try { sessionStorage.setItem(this.storageKey, JSON.stringify(HomeCasesSectionComponent.previous)); } catch { /* Optional persistence. */ }
        }
        this.cdr.markForCheck();
      },
      error: () => { this.images = []; this.cdr.markForCheck(); },
    });
  }

  removeImage(image: ImageItem): void {
    this.images = this.images.filter(item => item !== image);
  }

  ngOnDestroy(): void { this.subscription?.unsubscribe(); }
}
