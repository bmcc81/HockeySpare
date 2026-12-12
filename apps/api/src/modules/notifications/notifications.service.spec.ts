jest.mock('../../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('../push/push.service', () => ({ PushService: class {} }));
jest.mock('../../generated/prisma/client', () => ({ NotificationType: {} }));

import { NotificationsService } from './notifications.service';

const input = { userId: 'u1', type: 'GAME_LINEUP' as never, title: 'Lineup', body: 'You are in', link: '/my-team' };

function setup(push?: { sendToUser: jest.Mock }) {
  const prisma: any = { notification: { create: jest.fn(async ({ data }: any) => ({ id: 'n1', ...data })) } };
  return { service: new NotificationsService(prisma, push as never), prisma };
}

describe('NotificationsService.create', () => {
  it('saves the notice and pushes it to the person', async () => {
    const push = { sendToUser: jest.fn(async () => 1) };
    const { service, prisma } = setup(push);
    const n = await service.create(input);
    expect(n.id).toBe('n1');
    expect(prisma.notification.create).toHaveBeenCalled();
    expect(push.sendToUser).toHaveBeenCalledWith('u1', { title: 'Lineup', body: 'You are in', link: '/my-team' });
  });

  it('still saves the notice when push fails', async () => {
    const push = { sendToUser: jest.fn(async () => { throw new Error('push down'); }) };
    const { service } = setup(push);
    await expect(service.create(input)).resolves.toMatchObject({ id: 'n1' });
  });

  it('works without push', async () => {
    const { service } = setup();
    await expect(service.create(input)).resolves.toMatchObject({ id: 'n1' });
  });
});
