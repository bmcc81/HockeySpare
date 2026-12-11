import { ChangeDetectionStrategy, Component, Input, booleanAttribute } from '@angular/core';

export type BadgeTone =
  | 'primary'
  | 'secondary'
  | 'success'
  | 'danger'
  | 'warning'
  | 'info'
  | 'light'
  | 'dark';

/**
 * Bootstrap badge. The host element itself is the `.badge`, so call-site
 * utility classes (ms-1, border, fw-normal, ...) still apply:
 *
 *   <app-status-badge tone="warning" pill class="ms-1">{{ 'Preview' | t }}</app-status-badge>
 */
@Component({
  selector: 'app-status-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content />',
  host: {
    '[class]': 'badgeClass',
  },
})
export class StatusBadgeComponent {
  @Input() tone: BadgeTone = 'secondary';
  @Input({ transform: booleanAttribute }) pill = false;

  get badgeClass(): string {
    return `badge text-bg-${this.tone}${this.pill ? ' rounded-pill' : ''}`;
  }
}
