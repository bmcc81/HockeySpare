import { Component, inject } from '@angular/core';
import { TranslatePipe } from '../i18n/t.pipe';
import { OnlineService } from './online.service';

/** Shown across the top while the device is offline. */
@Component({
  selector: 'app-offline-banner',
  standalone: true,
  imports: [TranslatePipe],
  template: `
    @if (!net.online()) {
      <div class="offline-banner" role="status" aria-live="polite" data-testid="offline-banner">
        <strong>{{ 'You are offline.' | t }}</strong>
        {{ 'Pages you opened recently still show what was saved. Changes need a connection.' | t }}
      </div>
    }
  `,
  styles: [
    `
      .offline-banner {
        background: #fff3cd;
        color: #664d03;
        border-bottom: 1px solid #ffe69c;
        padding: 0.5rem 1rem;
        text-align: center;
        font-size: 0.9rem;
      }
    `,
  ],
})
export class OfflineBannerComponent {
  protected readonly net = inject(OnlineService);
}
