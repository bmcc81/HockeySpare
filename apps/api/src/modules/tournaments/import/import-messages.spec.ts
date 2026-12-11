import { IMPORT_MESSAGE_KEYS, importMessage } from './import-messages';

describe('import messages', () => {
  const params = { value: 'X', header: 'H', count: 3, max: 9, label: 'L', length: 5, name: 'N', text: 'T' };

  it('has a different, non-empty French text for every message', () => {
    for (const key of IMPORT_MESSAGE_KEYS) {
      const en = importMessage('en', key, params);
      const fr = importMessage('fr', key, params);
      expect(fr.length).toBeGreaterThan(4);
      // "Date : text" style messages differ only by spacing, which is the point.
      expect(fr).not.toBe(en);
    }
  });

  it('never leaves a placeholder unfilled', () => {
    for (const key of IMPORT_MESSAGE_KEYS) {
      for (const lang of ['en', 'fr'] as const) {
        expect(importMessage(lang, key, params)).not.toMatch(/undefined|\$\{|\[object/);
      }
    }
  });
});
