import { StripeService } from './stripe.service';

describe('StripeService connected accounts (Accounts v2)', () => {
  const accountsCreate = jest.fn();
  const linksCreate = jest.fn();
  let service: StripeService;

  beforeEach(() => {
    jest.resetAllMocks();
    service = new StripeService();
    jest.spyOn(service, 'getClient').mockReturnValue({
      v2: { core: { accounts: { create: accountsCreate }, accountLinks: { create: linksCreate } } },
    } as never);
  });

  it('creates a v2 account that takes card payments and has an Express dashboard', async () => {
    accountsCreate.mockResolvedValue({ id: 'acct_123' });

    await expect(service.createConnectedAccount('  Eagles ', 'cap@example.com')).resolves.toBe('acct_123');

    const params = accountsCreate.mock.calls[0][0];
    expect(params.display_name).toBe('Eagles');
    expect(params.contact_email).toBe('cap@example.com');
    expect(params.dashboard).toBe('express');
    expect(params.identity.country).toBe('ca');
    expect(params.defaults.currency).toBe('cad');
    expect(params.defaults.responsibilities).toEqual({
      fees_collector: 'application_express',
      losses_collector: 'application',
    });
    expect(params.configuration.merchant.capabilities.card_payments.requested).toBe(true);
    expect(
      params.configuration.recipient.capabilities.stripe_balance.stripe_transfers.requested,
    ).toBe(true);
  });

  it('shortens very long names and leaves a blank name out', async () => {
    accountsCreate.mockResolvedValue({ id: 'acct_1' });
    await service.createConnectedAccount('x'.repeat(300), 'a@b.c');
    expect(accountsCreate.mock.calls[0][0].display_name).toHaveLength(100);

    await service.createConnectedAccount('   ', 'a@b.c');
    expect(accountsCreate.mock.calls[1][0].display_name).toBeUndefined();
  });

  it('creates an onboarding link for the merchant and recipient setup', async () => {
    linksCreate.mockResolvedValue({ url: 'https://connect.stripe.com/setup/abc' });

    await expect(service.createOnboardingLink('acct_123', 'https://app/return')).resolves.toBe(
      'https://connect.stripe.com/setup/abc',
    );

    expect(linksCreate).toHaveBeenCalledWith({
      account: 'acct_123',
      use_case: {
        type: 'account_onboarding',
        account_onboarding: {
          configurations: ['merchant', 'recipient'],
          refresh_url: 'https://app/return',
          return_url: 'https://app/return',
        },
      },
    });
  });
});
