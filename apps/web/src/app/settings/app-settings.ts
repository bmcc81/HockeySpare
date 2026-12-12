import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { I18nService } from '../core/i18n/i18n.service';
import { TranslatePipe } from '../core/i18n/t.pipe';
import { PushClientService } from '../core/push/push-client.service';
import { InstallService } from '../core/pwa/install.service';
import { AlertComponent } from '../shared/ui/alert';
import { apiErrorMessage } from '../shared/utils/api-error';

/** Install the app and turn push notifications on for this device. */
@Component({
  selector: 'app-app-settings',
  standalone: true,
  imports: [CommonModule, AlertComponent, TranslatePipe],
  templateUrl: './app-settings.html',
})
export class AppSettingsComponent implements OnInit {
  protected readonly push = inject(PushClientService);
  protected readonly install = inject(InstallService);
  private readonly i18n = inject(I18nService);

  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  ngOnInit(): void {
    void this.push.refresh();
  }

  async toggle(): Promise<void> {
    this.error.set(null);
    this.notice.set(null);
    try {
      if (this.push.status() === 'on') {
        await this.push.disable();
      } else {
        await this.push.enable();
      }
    } catch (err) {
      this.error.set(apiErrorMessage(err, this.i18n.t('Could not change push notifications.')));
    }
  }

  async test(): Promise<void> {
    this.error.set(null);
    this.notice.set(null);
    try {
      const n = await this.push.sendTest();
      this.notice.set(
        n > 0
          ? this.i18n.t('Test sent. It should arrive in a few seconds.')
          : this.i18n.t('Nothing was sent. Turn push on for this device first.'),
      );
    } catch (err) {
      this.error.set(apiErrorMessage(err, this.i18n.t('Could not send the test.')));
    }
  }
}
