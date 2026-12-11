import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/**
 * Muted status text for the "loading" and "nothing here yet" states of a
 * list or page. The host element carries the styling, so layout classes at
 * the call site still apply:
 *
 *   <app-state-message *ngIf="loading()" kind="loading" class="text-center py-5">
 *     {{ 'Loading leagues...' | t }}
 *   </app-state-message>
 */
@Component({
  selector: 'app-state-message',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content />',
  host: {
    class: 'text-secondary',
    role: 'status',
    '[attr.aria-live]': "kind === 'loading' ? 'polite' : null",
    style: 'display: block',
  },
})
export class StateMessageComponent {
  @Input() kind: 'loading' | 'empty' = 'loading';
}
