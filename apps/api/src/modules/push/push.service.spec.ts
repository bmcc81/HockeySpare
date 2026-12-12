jest.mock('../../prisma/prisma.service', () => ({ PrismaService: class {} }));

const sendNotification = jest.fn();
const setVapidDetails = jest.fn();
jest.mock('web-push', () => ({ setVapidDetails: (...a: unknown[]) => setVapidDetails(...a), sendNotification: (...a: unknown[]) => sendNotification(...a) }));

import { PushService } from './push.service';

const sub = (id: string) => ({ id, userId: 'u1', endpoint: `https://push.example/${id}`, p256dh: 'p', auth: 'a' });

function setup(subs: any[] = [sub('s1'), sub('s2')]) {
  const prisma: any = {
    pushSubscription: {
      upsert: jest.fn(async () => ({})),
      deleteMany: jest.fn(async () => ({ count: 1 })),
      findMany: jest.fn(async () => subs),
      update: jest.fn(async () => ({})),
    },
  };
  return { service: new PushService(prisma), prisma };
}

describe('PushService', () => {
  const env = { ...process.env };
  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...env, VAPID_PUBLIC_KEY: 'pub', VAPID_PRIVATE_KEY: 'priv', APP_URL: 'https://hs.example' };
    sendNotification.mockResolvedValue({});
  });
  afterAll(() => {
    process.env = env;
  });

  it('is off without VAPID keys, and sends nothing', async () => {
    delete process.env.VAPID_PUBLIC_KEY;
    const { service, prisma } = setup();
    expect(service.config()).toEqual({ enabled: false, publicKey: null });
    expect(await service.sendToUser('u1', { title: 't', body: 'b' })).toBe(0);
    expect(prisma.pushSubscription.findMany).not.toHaveBeenCalled();
  });

  it('is on with keys and shares only the public key', () => {
    const { service } = setup();
    expect(service.config()).toEqual({ enabled: true, publicKey: 'pub' });
    expect(setVapidDetails).toHaveBeenCalledWith('https://hs.example', 'pub', 'priv');
  });

  it('sends a notification payload to every device, with a tap target', async () => {
    const { service } = setup();
    expect(await service.sendToUser('u1', { title: 'Lineup', body: 'You are in', link: '/my-team' })).toBe(2);
    expect(sendNotification).toHaveBeenCalledTimes(2);
    const [target, payload] = sendNotification.mock.calls[0];
    expect(target).toEqual({ endpoint: 'https://push.example/s1', keys: { p256dh: 'p', auth: 'a' } });
    expect(JSON.parse(payload).notification).toMatchObject({
      title: 'Lineup',
      body: 'You are in',
      data: { onActionClick: { default: { operation: 'navigateLastFocusedOrOpen', url: 'https://hs.example/my-team' } } },
    });
  });

  it('drops a device the browser no longer knows (410) and keeps the rest', async () => {
    const { service, prisma } = setup();
    sendNotification.mockRejectedValueOnce(Object.assign(new Error('gone'), { statusCode: 410 })).mockResolvedValueOnce({});
    expect(await service.sendToUser('u1', { title: 't', body: 'b' })).toBe(1);
    expect(prisma.pushSubscription.deleteMany).toHaveBeenCalledWith({ where: { id: 's1' } });
  });

  it('keeps a device after another kind of failure and never throws', async () => {
    const { service, prisma } = setup();
    sendNotification.mockRejectedValue(Object.assign(new Error('boom'), { statusCode: 500 }));
    await expect(service.sendToUser('u1', { title: 't', body: 'b' })).resolves.toBe(0);
    expect(prisma.pushSubscription.deleteMany).not.toHaveBeenCalled();
  });

  it('does not throw when the lookup itself fails', async () => {
    const { service, prisma } = setup();
    prisma.pushSubscription.findMany.mockRejectedValue(new Error('db down'));
    await expect(service.sendToUser('u1', { title: 't', body: 'b' })).resolves.toBe(0);
  });

  it('moves a browser to the current user on subscribe, and unsubscribes only your own', async () => {
    const { service, prisma } = setup();
    await service.subscribe('u2', { endpoint: 'https://push.example/x', keys: { p256dh: 'p', auth: 'a' }, userAgent: 'UA' });
    expect(prisma.pushSubscription.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { endpoint: 'https://push.example/x' }, update: expect.objectContaining({ userId: 'u2' }) }),
    );
    await service.unsubscribe('u2', 'https://push.example/x');
    expect(prisma.pushSubscription.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u2', endpoint: 'https://push.example/x' } });
  });
});
