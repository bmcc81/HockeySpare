import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/** The parts of the `web-push` package this service uses. */
type WebPush = {
  setVapidDetails(subject: string, publicKey: string, privateKey: string): void;
  sendNotification(
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload: string,
    options?: { TTL?: number },
  ): Promise<unknown>;
};

export interface PushMessage {
  title: string;
  body: string;
  /** An in-app path such as /leagues/abc, opened when the notice is tapped. */
  link?: string | null;
}

export interface PushSubscriptionInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  userAgent?: string | null;
}

/** Load lazily so a Pi without the package still runs; push is simply off there. */
function loadWebPush(): WebPush | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('web-push') as WebPush;
  } catch {
    return null;
  }
}

/**
 * Browser and phone push. Every in-app notice is also pushed to the devices the person turned
 * push on for. Push is best effort: a failure never stops the notice itself.
 * Needs VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY (and the `web-push` package) to be on.
 */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private webPush: WebPush | null | undefined;

  constructor(private readonly prisma: PrismaService) {}

  private client(): WebPush | null {
    if (this.webPush !== undefined) return this.webPush;

    const publicKey = process.env.VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    const lib = publicKey && privateKey ? loadWebPush() : null;

    if (lib && publicKey && privateKey) {
      lib.setVapidDetails(
        process.env.VAPID_SUBJECT || process.env.APP_URL || 'mailto:support@hockeyspare.app',
        publicKey,
        privateKey,
      );
    } else if (publicKey && privateKey) {
      this.logger.warn('VAPID keys are set but the web-push package is not installed; push is off.');
    }

    this.webPush = lib;
    return lib;
  }

  isConfigured(): boolean {
    return this.client() !== null;
  }

  /** What the browser needs to subscribe. */
  config(): { enabled: boolean; publicKey: string | null } {
    const enabled = this.isConfigured();
    return { enabled, publicKey: enabled ? (process.env.VAPID_PUBLIC_KEY ?? null) : null };
  }

  async subscribe(userId: string, input: PushSubscriptionInput) {
    // One endpoint is one browser: if someone else signed in there before, it now belongs to this user.
    await this.prisma.pushSubscription.upsert({
      where: { endpoint: input.endpoint },
      create: {
        userId,
        endpoint: input.endpoint,
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
        userAgent: input.userAgent?.slice(0, 300) ?? null,
      },
      update: {
        userId,
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
        userAgent: input.userAgent?.slice(0, 300) ?? null,
      },
    });
    return { subscribed: true };
  }

  async unsubscribe(userId: string, endpoint: string) {
    await this.prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
    return { subscribed: false };
  }

  /** Sends one message to every device of the user. Never throws. Returns how many devices got it. */
  async sendToUser(userId: string, message: PushMessage): Promise<number> {
    const lib = this.client();
    if (!lib) return 0;

    try {
      const subs = await this.prisma.pushSubscription.findMany({ where: { userId } });
      if (!subs.length) return 0;

      const base = (process.env.APP_URL ?? '').replace(/\/$/, '');
      const url = message.link ? `${base}${message.link}` : `${base}/`;
      // The Angular service worker shows this as a notification and opens `url` when it is tapped.
      const payload = JSON.stringify({
        notification: {
          title: message.title,
          body: message.body,
          icon: '/icons/icon-192x192.png',
          badge: '/icons/icon-96x96.png',
          data: { onActionClick: { default: { operation: 'navigateLastFocusedOrOpen', url } } },
        },
      });

      let delivered = 0;
      for (const sub of subs) {
        try {
          await lib.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            payload,
            { TTL: 60 * 60 * 24 },
          );
          delivered += 1;
          await this.prisma.pushSubscription.update({ where: { id: sub.id }, data: { lastUsedAt: new Date() } });
        } catch (err) {
          const status = (err as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) {
            // The browser dropped this subscription (uninstalled, or permission removed).
            await this.prisma.pushSubscription.deleteMany({ where: { id: sub.id } });
          } else {
            this.logger.warn(`Push to ${sub.id} failed: ${(err as Error).message}`);
          }
        }
      }
      return delivered;
    } catch (err) {
      this.logger.error(`Push for user ${userId} failed: ${(err as Error).message}`);
      return 0;
    }
  }
}
