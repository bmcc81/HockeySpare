import {
  codeState,
  discountCents,
  normalizeCode,
  openingProblems,
  paymentPlan,
  paymentSchedule,
  quote,
  settingsProblems,
  stripeState,
  RegistrationSettingsInput,
} from './registration-rules';

const ok: RegistrationSettingsInput = {
  isOpen: true,
  seasonFeeCents: 100000,
  depositCents: 20000,
  instalment1Cents: null,
  instalment1DueAt: new Date('2027-01-15'),
  instalment2DueAt: new Date('2027-02-15'),
  waiverText: 'I agree.',
  teamLimit: null,
};

describe('paymentPlan', () => {
  it('splits the balance after the deposit into equal halves', () => {
    expect(paymentPlan(100000, 20000, null)).toEqual({
      depositCents: 20000,
      instalment1Cents: 40000,
      instalment2Cents: 40000,
    });
  });

  it('gives the odd cent to the first instalment so the parts add up', () => {
    const plan = paymentPlan(10001, 1, null);
    expect(plan.depositCents + plan.instalment1Cents + plan.instalment2Cents).toBe(10001);
    expect(plan.instalment1Cents).toBeGreaterThanOrEqual(plan.instalment2Cents);
  });

  it('uses a set first instalment and leaves the rest to the second', () => {
    expect(paymentPlan(100000, 20000, 60000)).toEqual({
      depositCents: 20000,
      instalment1Cents: 60000,
      instalment2Cents: 20000,
    });
  });

  it('ignores a first instalment bigger than the balance', () => {
    expect(paymentPlan(100000, 20000, 90000).instalment1Cents).toBe(40000);
  });

  it('has no instalments when the deposit is the whole fee', () => {
    expect(paymentPlan(50000, 50000, null)).toEqual({
      depositCents: 50000,
      instalment1Cents: 0,
      instalment2Cents: 0,
    });
  });
});

describe('openingProblems', () => {
  it('has none for a complete league with Stripe ready', () => {
    expect(openingProblems(ok, 'READY')).toEqual([]);
  });

  it('needs Stripe', () => {
    expect(openingProblems(ok, 'NONE')).toEqual(['Connect the league to Stripe first.']);
  });

  it('asks to finish Stripe when the account exists but cannot pay out yet', () => {
    expect(openingProblems(ok, 'PENDING')).toEqual([
      'Finish connecting Stripe: it still needs a few details.',
    ]);
  });

  it('needs a fee, a deposit and a waiver', () => {
    const problems = openingProblems(
      { ...ok, seasonFeeCents: 0, depositCents: 0, waiverText: '  ' },
      'READY',
    );
    expect(problems).toEqual(
      expect.arrayContaining(['Set a season fee.', 'Set a deposit.', 'Add the waiver text.']),
    );
  });

  it('needs due dates, in order, when there is a balance', () => {
    expect(openingProblems({ ...ok, instalment1DueAt: null }, 'READY')).toContain(
      'Set both instalment due dates.',
    );
    expect(
      openingProblems({ ...ok, instalment2DueAt: new Date('2027-01-01') }, 'READY'),
    ).toContain('The second instalment must be due after the first.');
  });

  it('does not need due dates when the deposit covers the fee', () => {
    expect(
      openingProblems(
        { ...ok, depositCents: 100000, instalment1DueAt: null, instalment2DueAt: null },
        'READY',
      ),
    ).toEqual([]);
  });
});

describe('stripeState', () => {
  it('tells none, pending and ready apart', () => {
    expect(stripeState(null, false)).toBe('NONE');
    expect(stripeState('acct_1', false)).toBe('PENDING');
    expect(stripeState('acct_1', true)).toBe('READY');
  });
});

describe('settingsProblems', () => {
  it('catches a deposit over the fee, a big first instalment and a bad limit', () => {
    expect(settingsProblems({ ...ok, depositCents: 200000 })).toContain(
      'The deposit cannot be more than the season fee.',
    );
    expect(settingsProblems({ ...ok, instalment1Cents: 90000 })).toContain(
      'The first instalment cannot be more than the balance after the deposit.',
    );
    expect(settingsProblems({ ...ok, teamLimit: 0 })).toContain('The team limit must be at least 1.');
  });

  it('accepts good settings', () => {
    expect(settingsProblems(ok)).toEqual([]);
  });
});

describe('discount codes', () => {
  it('normalizes what a captain types', () => {
    expect(normalizeCode(' early bird ')).toBe('EARLYBIRD');
  });

  it('reports why a code cannot be used', () => {
    const now = new Date('2027-01-01');
    const base = { percentOff: 10, amountOffCents: null, expiresAt: null, maxUses: null, usedCount: 0, active: true };
    expect(codeState(base, now)).toBe('OK');
    expect(codeState({ ...base, active: false }, now)).toBe('INACTIVE');
    expect(codeState({ ...base, expiresAt: new Date('2026-12-31') }, now)).toBe('EXPIRED');
    expect(codeState({ ...base, maxUses: 2, usedCount: 2 }, now)).toBe('USED_UP');
    expect(codeState({ ...base, maxUses: 2, usedCount: 1 }, now)).toBe('OK');
  });

  it('takes a percent or a fixed amount off, never more than the total', () => {
    expect(discountCents(100000, { percentOff: 15, amountOffCents: null })).toBe(15000);
    expect(discountCents(100000, { percentOff: null, amountOffCents: 5000 })).toBe(5000);
    expect(discountCents(3000, { percentOff: null, amountOffCents: 5000 })).toBe(3000);
    expect(discountCents(100000, { percentOff: 100, amountOffCents: null })).toBe(100000);
  });
});

describe('quote and paymentSchedule', () => {
  const settings = { seasonFeeCents: 100000, depositCents: 20000, instalment1Cents: null };

  it('works out the plan with no code', () => {
    const q = quote(settings, null);
    expect(q).toMatchObject({ seasonFeeCents: 100000, discountCents: 0, totalCents: 100000 });
    expect(q.plan).toEqual({ depositCents: 20000, instalment1Cents: 40000, instalment2Cents: 40000 });
  });

  it('takes the code off the fee before the deposit and instalments are worked out', () => {
    const q = quote(settings, { percentOff: 10, amountOffCents: null });
    expect(q.discountCents).toBe(10000);
    expect(q.totalCents).toBe(90000);
    expect(q.plan).toEqual({ depositCents: 20000, instalment1Cents: 35000, instalment2Cents: 35000 });
  });

  it('shrinks the deposit when a code takes the total below it', () => {
    const q = quote(settings, { percentOff: null, amountOffCents: 95000 });
    expect(q.totalCents).toBe(5000);
    expect(q.plan).toEqual({ depositCents: 5000, instalment1Cents: 0, instalment2Cents: 0 });
  });

  it('lists the deposit then both instalments with their dates', () => {
    const d1 = new Date('2027-01-15');
    const d2 = new Date('2027-02-15');
    expect(paymentSchedule(quote(settings, null).plan, d1, d2)).toEqual([
      { kind: 'DEPOSIT', amountCents: 20000, dueAt: null },
      { kind: 'INSTALMENT_1', amountCents: 40000, dueAt: d1 },
      { kind: 'INSTALMENT_2', amountCents: 40000, dueAt: d2 },
    ]);
  });

  it('leaves out payments of zero, and everything for a free registration', () => {
    const small = quote(settings, { percentOff: null, amountOffCents: 95000 });
    expect(paymentSchedule(small.plan, null, null).map((r) => r.kind)).toEqual(['DEPOSIT']);
    const free = quote(settings, { percentOff: 100, amountOffCents: null });
    expect(paymentSchedule(free.plan, null, null)).toEqual([]);
  });
});
