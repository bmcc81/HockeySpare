import { Injectable, NgZone, inject, signal } from '@angular/core';

type InstallPromptEvent = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

/**
 * "Install the app". Chrome and Edge offer an install prompt we can trigger from a button.
 * iPhones and iPads have none: the person has to use Share, then Add to Home Screen.
 */
@Injectable({ providedIn: 'root' })
export class InstallService {
  private readonly zone = inject(NgZone);
  private deferred: InstallPromptEvent | null = null;

  /** The browser is ready to show its install prompt. */
  readonly canPrompt = signal(false);
  /** Already running as an installed app. */
  readonly installed = signal(this.isStandalone());
  readonly ios = signal(this.isIos());

  constructor() {
    if (typeof window === 'undefined') return;

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferred = e as InstallPromptEvent;
      this.zone.run(() => this.canPrompt.set(true));
    });

    window.addEventListener('appinstalled', () => {
      this.deferred = null;
      this.zone.run(() => {
        this.canPrompt.set(false);
        this.installed.set(true);
      });
    });
  }

  async install(): Promise<void> {
    const ev = this.deferred;
    if (!ev) return;
    await ev.prompt();
    await ev.userChoice;
    // The prompt can only be used once.
    this.deferred = null;
    this.canPrompt.set(false);
  }

  private isStandalone(): boolean {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(display-mode: standalone)').matches === true ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    );
  }

  private isIos(): boolean {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent;
    // iPadOS reports itself as a Mac with a touch screen.
    return /iphone|ipad|ipod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  }
}
