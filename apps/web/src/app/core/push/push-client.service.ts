import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { SwPush } from '@angular/service-worker';
import { firstValueFrom } from 'rxjs';

export type PushStatus =
  /** This browser cannot do push (or the app is not running from the installed build). */
  | 'unsupported'
  /** The server has no push keys yet. */
  | 'not-set-up'
  /** The person blocked notifications for this site in the browser. */
  | 'blocked'
  | 'off'
  | 'on';

/** Turns push notifications on or off for this browser or phone. */
@Injectable({ providedIn: 'root' })
export class PushClientService {
  private readonly http = inject(HttpClient);
  private readonly sw = inject(SwPush);

  readonly serverReady = signal<boolean | null>(null);
  readonly subscribed = signal(false);
  readonly busy = signal(false);
  private readonly permission = signal<NotificationPermission | 'none'>(
    typeof Notification === 'undefined' ? 'none' : Notification.permission,
  );

  readonly status = computed<PushStatus>(() => {
    if (!this.sw.isEnabled || this.permission() === 'none') return 'unsupported';
    if (this.serverReady() === false) return 'not-set-up';
    if (this.permission() === 'denied') return 'blocked';
    return this.subscribed() ? 'on' : 'off';
  });

  /** Reads what the server and this browser currently say. */
  async refresh(): Promise<void> {
    if (!this.sw.isEnabled) return;
    try {
      const cfg = await firstValueFrom(this.http.get<{ enabled: boolean }>('/api/push/config'));
      this.serverReady.set(cfg.enabled);
    } catch {
      this.serverReady.set(null);
    }
    this.permission.set(typeof Notification === 'undefined' ? 'none' : Notification.permission);
    const sub = await firstValueFrom(this.sw.subscription);
    this.subscribed.set(!!sub);
    // The server may have dropped its copy (or never got it). Saving again is safe: it is an upsert.
    if (sub && this.permission() === 'granted') {
      const json = sub.toJSON();
      try {
        await firstValueFrom(
          this.http.post('/api/push/subscriptions', { endpoint: json.endpoint, keys: json.keys }),
        );
      } catch {
        // Not critical; the person can switch push off and on again.
      }
    }
  }

  async enable(): Promise<void> {
    this.busy.set(true);
    try {
      const cfg = await firstValueFrom(
        this.http.get<{ enabled: boolean; publicKey: string | null }>('/api/push/config'),
      );
      this.serverReady.set(cfg.enabled);
      if (!cfg.enabled || !cfg.publicKey) return;

      const sub = await this.sw.requestSubscription({ serverPublicKey: cfg.publicKey });
      const json = sub.toJSON();
      await firstValueFrom(
        this.http.post('/api/push/subscriptions', { endpoint: json.endpoint, keys: json.keys }),
      );
      this.subscribed.set(true);
    } finally {
      this.permission.set(typeof Notification === 'undefined' ? 'none' : Notification.permission);
      this.busy.set(false);
    }
  }

  async disable(): Promise<void> {
    this.busy.set(true);
    try {
      const sub = await firstValueFrom(this.sw.subscription);
      if (sub) {
        await firstValueFrom(this.http.post('/api/push/subscriptions/remove', { endpoint: sub.endpoint }));
        await sub.unsubscribe();
      }
      this.subscribed.set(false);
    } finally {
      this.busy.set(false);
    }
  }

  /** Asks the server to push a test message to this person's devices. Returns how many got it. */
  async sendTest(): Promise<number> {
    const r = await firstValueFrom(this.http.post<{ delivered: number }>('/api/push/test', {}));
    return r.delivered;
  }
}
