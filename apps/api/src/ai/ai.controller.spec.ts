import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AiController } from './ai.controller';
jest.mock('./ai.service', () => ({ AiService: class AiService {} }));
import { AiService } from './ai.service';
import { helpArticlesFor } from './help-seed';

describe('AiController help', () => {
  let app: INestApplication;
  const askHelp = jest.fn().mockResolvedValue({ answer: 'ok', sources: [] });
  const service = {
    listHelpArticles: (lang: 'en' | 'fr') => helpArticlesFor(lang),
    askHelp,
    seedHelpArticles: jest.fn(),
  };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      controllers: [AiController],
      providers: [{ provide: AiService, useValue: service }],
    }).compile();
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
});
