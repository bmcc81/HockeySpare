import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { I18nService } from './i18n.service';

/** EN | FR switch; shows the language you would switch to. */
@Component({
  selector: 'app-language-toggle',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="lang-toggle"
      [attr.lang]="i18n.lang() === 'fr' ? 'en' : 'fr'"
      [attr.aria-label]="i18n.lang() === 'fr' ? 'Switch to English' : 'Passer au français'"
      (click)="i18n.toggle()"
    >
      {{ i18n.lang() === 'fr' ? 'EN' : 'FR' }}
    </button>
  `,
  styleUrl: './language-toggle.scss',
})
export class LanguageToggleComponent {
  readonly i18n = inject(I18nService);
}
