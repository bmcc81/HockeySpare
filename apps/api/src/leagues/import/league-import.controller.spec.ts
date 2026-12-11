import { BadRequestException, StreamableFile } from '@nestjs/common';
jest.mock('../../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('../leagues.service', () => ({ LeaguesService: class {} }));
jest.mock('./league-import.service', () => ({ LeagueImportService: class {} }));

import { LeagueImportController } from './league-import.controller';

function setup() {
  const importer = { run: jest.fn(async () => ({ ok: true })) };
  const leagues = { assertUserIsLeagueManager: jest.fn(async () => undefined) };
  return { importer, leagues, controller: new LeagueImportController(importer as never, leagues as never) };
}
const req = { user: { id: 'u1' } };

describe('LeagueImportController', () => {
  it('serves the template to a league manager', async () => {
    const { controller, leagues } = setup();
    const set = jest.fn();
    const out = await controller.template(req, 'l1', { set } as never);
    expect(leagues.assertUserIsLeagueManager).toHaveBeenCalledWith('u1', 'l1');
    expect(out).toBeInstanceOf(StreamableFile);
    expect(set).toHaveBeenCalledWith(expect.objectContaining({ 'Content-Disposition': expect.stringContaining('league-import-template.xlsx') }));
  });

  it('passes the options through to the importer', async () => {
    const { controller, importer } = setup();
    const buffer = Buffer.from('x');
    await controller.importFile(req, 'l1', { buffer }, 'true', 'America/Montreal', 'fr', 'true');
    expect(importer.run).toHaveBeenCalledWith({ userId: 'u1', leagueId: 'l1', file: buffer, timeZone: 'America/Montreal', dryRun: true, sendInvites: true, lang: 'fr' });
  });

  it('applies for real and without invites unless told otherwise', async () => {
    const { controller, importer } = setup();
    await controller.importFile(req, 'l1', { buffer: Buffer.from('x') });
    expect(importer.run).toHaveBeenCalledWith(expect.objectContaining({ dryRun: false, sendInvites: false, timeZone: 'UTC', lang: 'en' }));
  });

  it('says so, in the right language, when no file is sent', async () => {
    const { controller } = setup();
    await expect(controller.importFile(req, 'l1', undefined, 'true', undefined, 'fr')).rejects.toBeInstanceOf(BadRequestException);
  });
});
