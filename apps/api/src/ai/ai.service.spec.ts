jest.mock('../prisma/prisma.service', () => ({ PrismaService: class PrismaService {} }));

import { ServiceUnavailableException } from '@nestjs/common';
import { AiService } from './ai.service';

describe('AiService when Ollama is not available', () => {
  const upsert = jest.fn();
  const service = new AiService({ helpArticle: { upsert, findMany: jest.fn() } } as never);
  const realFetch = global.fetch;

  afterEach(() => {
    global.fetch = realFetch;
    upsert.mockReset();
  });

  it('seed says Ollama is not reachable, and writes nothing', async () => {
    global.fetch = jest.fn().mockRejectedValue(new TypeError('fetch failed')) as never;
    const err = await service.seedHelpArticles().catch((e) => e);
    expect(err).toBeInstanceOf(ServiceUnavailableException);
    expect(err.message).toMatch(/Ollama is not reachable at http/);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('seed names the missing model with the command to install it', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 404 }) as never;
    const err = await service.seedHelpArticles().catch((e) => e);
    expect(err).toBeInstanceOf(ServiceUnavailableException);
    expect(err.message).toMatch(/ollama pull nomic-embed-text/);
  });

  it('asking the Help AI gives the same clear message', async () => {
    global.fetch = jest.fn().mockRejectedValue(new TypeError('fetch failed')) as never;
    await expect(service.askHelp({ question: 'hi' })).rejects.toThrow(/Ollama is not reachable/);
  });
});
