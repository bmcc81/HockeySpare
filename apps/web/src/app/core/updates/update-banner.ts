import { Component, inject, signal } from '@angular/core';
import { TranslatePipe } from '../i18n/t.pipe';
import { AppUpdateService } from './app-update.service';

/** "A new version is available" notice shown at the bottom of the screen. */
@Component({
  selector: 'app-update-banner',
  standalone: true,
  imports: [TranslatePipe],
  template: `
    @if (updates.updateReady() && !dismissed()) {
      <div class="update-banner" role="status" aria-live="polite">
        <span>{{ 'A new version of HockeySpare is available.' | t }}</span>
        <button type="button" class="btn btn-sm btn-light" (click)="updates.reload()">
          {{ 'Refresh' | t }}
        </button>
        <button type="button" class="btn btn-sm btn-link text-white" (click)="dismissed.set(true)">
          {{ 'Later' | t }}
        </button>
      </div>
    }
  `,
  styleUrl: './update-banner.scss',
})
export class UpdateBannerComponent {
  protected readonly updates = inject(AppUpdateService);
  protected readonly dismissed = signal(false);

  constructor() {
    this.updates.start();
  }
}
