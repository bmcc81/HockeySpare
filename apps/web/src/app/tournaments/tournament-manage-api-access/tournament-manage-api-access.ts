import { CommonModule } from '@angular/common';
import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  TournamentApiKey,
  TournamentApiKeyCreated,
  TournamentWebhook,
} from '@hockeyspare/contracts';
import { TournamentsApiService } from '../../core/services/tournaments-api.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe, LocalDatePipe } from '../../core/i18n/t.pipe';
import { trackById } from '../../shared/utils/track-by';
import { apiErrorMessage } from '../../shared/utils/api-error';
import { AlertComponent } from '../../shared/ui/alert';
import { StateMessageComponent } from '../../shared/ui/state-message';

/** Owner-only panel for a tournament's API keys and webhooks. */
@Component({
  selector: 'app-tournament-manage-api-access',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    TranslatePipe,
    LocalDatePipe,
    AlertComponent,
    StateMessageComponent,
  ],
  templateUrl: './tournament-manage-api-access.html',
})
export class TournamentManageApiAccessComponent implements OnInit {
  private readonly tournamentsApi = inject(TournamentsApiService);
  private readonly i18n = inject(I18nService);
  private readonly fb = inject(NonNullableFormBuilder);

  @Input({ required: true }) tournamentId!: string;

  readonly trackById = trackById;

  apiKeys = signal<TournamentApiKey[]>([]);
  creatingApiKey = signal(false);
  apiKeyError = signal<string | null>(null);
  revokingApiKeyId = signal<string | null>(null);
  justCreatedApiKey = signal<TournamentApiKeyCreated | null>(null);

  webhooks = signal<TournamentWebhook[]>([]);
  creatingWebhook = signal(false);
  webhookError = signal<string | null>(null);
  deletingWebhookId = signal<string | null>(null);

  apiKeyForm = this.fb.group({
    label: ['', Validators.required],
  });

  webhookForm = this.fb.group({
    url: ['', Validators.required],
    secret: [''],
  });


  ngOnInit(): void {
    this.loadApiKeys();
    this.loadWebhooks();
  }

  private loadApiKeys(): void {
    this.tournamentsApi.listApiKeys(this.tournamentId).subscribe({
      next: (apiKeys) => {
        this.apiKeys.set(apiKeys);
      },
      error: () => {
        this.apiKeys.set([]);
      },
    });
  }

  private loadWebhooks(): void {
    this.tournamentsApi.listWebhooks(this.tournamentId).subscribe({
      next: (webhooks) => {
        this.webhooks.set(webhooks);
      },
      error: () => {
        this.webhooks.set([]);
      },
    });
  }

  createApiKey(): void {
    if (this.apiKeyForm.invalid || this.creatingApiKey()) {
      this.apiKeyForm.markAllAsTouched();
      return;
    }

    const value = this.apiKeyForm.getRawValue();

    this.creatingApiKey.set(true);
    this.apiKeyError.set(null);
    this.justCreatedApiKey.set(null);

    this.tournamentsApi
      .createApiKey(this.tournamentId, { label: value.label.trim() })
      .subscribe({
        next: (apiKey) => {
          this.creatingApiKey.set(false);
          this.justCreatedApiKey.set(apiKey);
          this.apiKeyForm.reset({ label: '' });
          this.loadApiKeys();
        },
        error: (err) => {
          this.apiKeyError.set(
            apiErrorMessage(err, this.i18n.t('Could not create this API key.')),
          );
          this.creatingApiKey.set(false);
        },
      });
  }

  revokeApiKey(keyId: string): void {
    this.revokingApiKeyId.set(keyId);
    this.apiKeyError.set(null);

    this.tournamentsApi.revokeApiKey(this.tournamentId, keyId).subscribe({
      next: () => {
        this.revokingApiKeyId.set(null);

        if (this.justCreatedApiKey()?.id === keyId) {
          this.justCreatedApiKey.set(null);
        }

        this.loadApiKeys();
      },
      error: (err) => {
        this.apiKeyError.set(
          apiErrorMessage(err, this.i18n.t('Could not revoke this API key.')),
        );
        this.revokingApiKeyId.set(null);
      },
    });
  }

  createWebhook(): void {
    if (this.webhookForm.invalid || this.creatingWebhook()) {
      this.webhookForm.markAllAsTouched();
      return;
    }

    const value = this.webhookForm.getRawValue();

    this.creatingWebhook.set(true);
    this.webhookError.set(null);

    this.tournamentsApi
      .createWebhook(this.tournamentId, {
        url: value.url.trim(),
        secret: value.secret.trim() || undefined,
      })
      .subscribe({
        next: () => {
          this.creatingWebhook.set(false);
          this.webhookForm.reset({ url: '', secret: '' });
          this.loadWebhooks();
        },
        error: (err) => {
          this.webhookError.set(
            apiErrorMessage(err, this.i18n.t('Could not add this webhook.')),
          );
          this.creatingWebhook.set(false);
        },
      });
  }

  deleteWebhook(webhookId: string): void {
    this.deletingWebhookId.set(webhookId);
    this.webhookError.set(null);

    this.tournamentsApi.deleteWebhook(this.tournamentId, webhookId).subscribe({
      next: () => {
        this.deletingWebhookId.set(null);
        this.loadWebhooks();
      },
      error: (err) => {
        this.webhookError.set(
          apiErrorMessage(err, this.i18n.t('Could not remove this webhook.')),
        );
        this.deletingWebhookId.set(null);
      },
    });
  }
}
