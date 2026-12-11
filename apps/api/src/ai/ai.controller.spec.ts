import { Test } from '@nestjs/testing';
import { ForbiddenException, INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AiController } from './ai.controller';
jest.mock('./ai.service', () => ({ AiService: class AiService {} }));
import { AiService } from './ai.service';
import { helpArticlesFor } from './help-seed';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

describe('AiController help', () => {
  let app: INestApplication;
  const askHelp = jest.fn().mockResolvedValue({ answer: 'ok', sources: [] });
  const service = {
    listHelpArticles: (lang: 'en' | 'fr') => helpArticlesFor(lang),
    askHelp,
    seedHelpArticles: jest.fn().mockResolvedValue({ count: 40 }),
    assertAppAdmin: jest.fn(),
  };

  // Stand-in for the real JWT guard: a request with an x-user header is signed in as that user.
  const fakeGuard = {
    canActivate: (ctx: import('@nestjs/common').ExecutionContext) => {
      const req = ctx.switchToHttp().getRequest();
      const id = req.headers['x-user'];
      if (!id) return false;
      req.user = { id };
      return true;
    },
  };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      controllers: [AiController],
      providers: [{ provide: AiService, useValue: service }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(fakeGuard)
      .compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));
    app.setGlobalPrefix('api');
    await app.init();
  });
  afterAll(() => app.close());

  it('serves English articles without a login', async () => {
    const res = await request(app.getHttpServer()).get('/api/ai/help/articles').expect(200);
    expect(res.body.length).toBeGreaterThan(20);
    expect(res.body[0]).toEqual(expect.objectContaining({ slug: 'create-team', title: 'Create a team' }));
  });

  it('serves French articles with ?lang=fr and falls back to English for unknown languages', async () => {
    const fr = await request(app.getHttpServer()).get('/api/ai/help/articles?lang=fr').expect(200);
    expect(fr.body[0].title).toBe('Créer une équipe');
    const other = await request(app.getHttpServer()).get('/api/ai/help/articles?lang=de').expect(200);
    expect(other.body[0].title).toBe('Create a team');
  });

  it('accepts lang on ask and rejects unsupported languages', async () => {
    await request(app.getHttpServer()).post('/api/ai/help/ask').send({ question: 'x', lang: 'fr' }).expect(201);
    expect(askHelp).toHaveBeenCalledWith(expect.objectContaining({ lang: 'fr' }));
    await request(app.getHttpServer()).post('/api/ai/help/ask').send({ question: 'x', lang: 'de' }).expect(400);
    await request(app.getHttpServer()).post('/api/ai/help/ask').send({ question: 'x' }).expect(201);
  });

  describe('POST help/seed', () => {
    beforeEach(() => {
      service.seedHelpArticles.mockClear();
      service.assertAppAdmin.mockReset();
    });

    it('rejects a request with no login, without seeding', async () => {
      await request(app.getHttpServer()).post('/api/ai/help/seed').expect(403);
      expect(service.seedHelpArticles).not.toHaveBeenCalled();
    });

    it('rejects a signed-in user who is not an admin', async () => {
      service.assertAppAdmin.mockRejectedValue(new ForbiddenException('Only an admin'));
      await request(app.getHttpServer()).post('/api/ai/help/seed').set('x-user', 'u2').expect(403);
      expect(service.assertAppAdmin).toHaveBeenCalledWith('u2');
      expect(service.seedHelpArticles).not.toHaveBeenCalled();
    });

    it('seeds for an admin', async () => {
      service.assertAppAdmin.mockResolvedValue(undefined);
      const res = await request(app.getHttpServer()).post('/api/ai/help/seed').set('x-user', 'u1').expect(201);
      expect(res.body).toEqual({ count: 40 });
    });
  });
});
