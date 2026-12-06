import { apiErrorMessage } from './api-error';
import { initials } from './initials';
import { trackById } from './track-by';

describe('shared utils', () => {
  describe('initials', () => {
    it('uses the first letter of up to two words, uppercased', () => {
      expect(initials('jane doe')).toBe('JD');
      expect(initials('  Jane   Quincy Doe ')).toBe('JQ');
      expect(initials('Madonna')).toBe('M');
    });

    it('returns an empty string for blank input', () => {
      expect(initials('   ')).toBe('');
    });
  });

  describe('trackById', () => {
    it('returns the item id', () => {
      expect(trackById(0, { id: 'abc' })).toBe('abc');
    });
  });

  describe('apiErrorMessage', () => {
    it('prefers the server message', () => {
      expect(apiErrorMessage({ error: { message: 'Nope' } }, 'Fallback')).toBe('Nope');
    });

    it('falls back when there is no server message', () => {
      expect(apiErrorMessage({ error: {} }, 'Fallback')).toBe('Fallback');
      expect(apiErrorMessage({}, 'Fallback')).toBe('Fallback');
      expect(apiErrorMessage(null, 'Fallback')).toBe('Fallback');
      expect(apiErrorMessage(undefined, 'Fallback')).toBe('Fallback');
    });
  });
});
