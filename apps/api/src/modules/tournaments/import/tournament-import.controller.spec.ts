jest.mock('../../../prisma/prisma.service', () => ({ PrismaService: class {} }));
jest.mock('../tournaments.service', () => ({ TournamentsService: class {} }));

import { ExecutionContext, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { JwtAuthGuard } from '../../../auth/jwt-auth.guard';
import { PrismaService } from '../../../prisma/prisma.service';
import { TournamentsService } from '../tournaments.service';
import { readWorkbook } from '../../../common/spreadsheet-import/read-workbook';
import { TournamentImportController } from './tournament-import.controller';
import { TournamentImportService } from './tournament-import.service';

describe('TournamentImportController (HTTP)', () => {
  let app: INestApplication;
  const canManage = jest.fn(async () => ({ id: 't1' }));

  beforeAll(async () => {
    const prisma = { tournament: { findUniqueOrThrow: async () => ({ venues: [], teams: [], games: [] }) } };

    const moduleRef = await Test.createTestingModule({
      controllers: [TournamentImportController],
      providers: [
        TournamentImportService,
        { provide: PrismaService, useValue: prisma },
        { provide: TournamentsService, useValue: { assertCanManageTournament: canManage } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (ctx: ExecutionContext) => {
          ctx.switchToHttp().getRequest().user = { id: 'u1' };
          return true;
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(() => app.close());

  it('serves the template as an .xlsx download', async () => {
    const res = await request(app.getHttpServer())
      .get('/tournaments/t1/import/template')
      .buffer()
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);

    expect(res.headers['content-type']).toContain('spreadsheetml.sheet');
    expect(res.headers['content-disposition']).toContain('hockeyspare-tournament-template.xlsx');
    expect((await readWorkbook(res.body as Buffer)).map((s) => s.sheet)).toContain('Games');
    expect(canManage).toHaveBeenCalledWith('u1', 't1');
  });

  it('previews an uploaded workbook', async () => {
    const wb = new ExcelJS.Workbook();
    const teams = wb.addWorksheet('Teams');
    teams.addRow(['Team name', 'Division']);
    teams.addRow(['Hawks', 'A']);
    const file = Buffer.from(await wb.xlsx.writeBuffer());

    const res = await request(app.getHttpServer())
      .post('/tournaments/t1/import?dryRun=true&timeZone=America/Toronto')
      .attach('file', file, 'teams.xlsx')
      .expect(201);

    expect(res.body).toMatchObject({ ok: true, dryRun: true, applied: false, counts: { teams: { add: 1, skip: 0 } } });
  });

  it('answers 400 for a missing file, an unreadable file and a bad time zone', async () => {
    await request(app.getHttpServer()).post('/tournaments/t1/import').expect(400);
    await request(app.getHttpServer())
      .post('/tournaments/t1/import?dryRun=true')
      .attach('file', Buffer.from('nope'), 'x.xlsx')
      .expect(400);
    await request(app.getHttpServer())
      .post('/tournaments/t1/import?dryRun=true&timeZone=Mars/Base')
      .attach('file', Buffer.from('nope'), 'x.xlsx')
      .expect(400);
  });
});
