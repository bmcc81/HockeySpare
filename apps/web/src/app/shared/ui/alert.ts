import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

export type AlertTone = 'danger' | 'warning' | 'success' | 'info';

/**
 * Bootstrap-style alert box. The host element itself is the `.alert`, so extra
 * utility classes at the call site still apply:
 *
 *   <app-alert *ngIf="error()" class="py-2 mb-0">{{ error() }}</app-alert>
 */
@Component({
  selector: 'app-alert',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content />',
  host: {
    '[class]': 'toneClass',
    role: 'alert',
    style: 'display: block',
  },
})
export class AlertComponent {
  @Input() tone: AlertTone = 'danger';

  get toneClass(): string {
    return `alert alert-${this.tone}`;
  }
}
