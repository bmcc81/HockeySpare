import { Injectable, InternalServerErrorException } from '@nestjs/common';
import Stripe from 'stripe';

@Injectable()
export class StripeService {
  private client: Stripe | null = null;

  getClient(): Stripe {
    if (this.client) {
      return this.client;
    }

    const secretKey = process.env.STRIPE_SECRET_KEY;

    if (!secretKey) {
      throw new InternalServerErrorException(
        'Payments are not configured. Set STRIPE_SECRET_KEY to enable Stripe.',
      );
    }

    this.client = new Stripe(secretKey);

    return this.client;
  }

  isConfigured(): boolean {
    return !!process.env.STRIPE_SECRET_KEY;
  }

  /**
   * Creates a connected account that takes card payments itself (direct charges) and gets paid out
   * through the Express dashboard. Uses the Accounts v2 API: Stripe no longer lets new platforms
   * create accounts with POST /v1/accounts. Once created, the account works with the v1 endpoints
   * the rest of the app uses (retrieve, Checkout Sessions with a Stripe-Account header).
   * Returns the account id (acct_...).
   */
  async createConnectedAccount(displayName: string, contactEmail: string): Promise<string> {
    const account = await this.getClient().v2.core.accounts.create({
      display_name: displayName.trim().slice(0, 100) || undefined,
      contact_email: contactEmail || undefined,
      dashboard: 'express',
      // Stripe needs the country before the merchant setup. Leagues and teams here are in Canada.
      identity: { country: (process.env.STRIPE_CONNECT_COUNTRY || 'ca').toLowerCase() },
      // The same split a v1 "express" account has: the platform is on the hook for fees and losses.
      defaults: {
        currency: 'cad',
        responsibilities: {
          fees_collector: 'application_express',
          losses_collector: 'application',
        },
      },
      configuration: {
        merchant: { capabilities: { card_payments: { requested: true } } },
        recipient: {
          capabilities: { stripe_balance: { stripe_transfers: { requested: true } } },
        },
      },
    });

    return account.id;
  }

  /** A one-time link that sends the person to Stripe to finish setting up their account. */
  async createOnboardingLink(accountId: string, returnUrl: string): Promise<string> {
    const link = await this.getClient().v2.core.accountLinks.create({
      account: accountId,
      use_case: {
        type: 'account_onboarding',
        account_onboarding: {
          configurations: ['merchant', 'recipient'],
          refresh_url: returnUrl,
          return_url: returnUrl,
        },
      },
    });

    return link.url;
  }
}
