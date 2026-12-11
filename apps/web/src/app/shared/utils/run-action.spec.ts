import { signal } from '@angular/core';
import { Subject, of, throwError } from 'rxjs';
import { runAction } from './run-action';

describe('runAction', () => {
  it('marks a boolean flag busy, clears the error, then calls onSuccess with it off', () => {
    const busy = signal(false);
    const error = signal<string | null>('old');
    const request = new Subject<string>();
    const seen: boolean[] = [];

    runAction(request, {
      busy,
      error,
      failMessage: 'Failed',
      onSuccess: () => seen.push(busy()),
    });

    expect(busy()).toBe(true);
    expect(error()).toBeNull();

    request.next('done');

    expect(busy()).toBe(false);
    expect(seen).toEqual([false]);
  });

  it('uses the id while an id signal is busy and resets it to null', () => {
    const busy = signal<string | null>(null);
    const request = new Subject<void>();

    runAction(request, { busy, id: 'v1', error: signal(null), failMessage: 'x', onSuccess: () => {} });
    expect(busy()).toBe('v1');

    request.next();
    expect(busy()).toBeNull();
  });

  it('shows the server message on failure, else the fallback, and switches busy off', () => {
    const busy = signal(false);
    const error = signal<string | null>(null);
    const onSuccess = vi.fn();

    runAction(throwError(() => ({ error: { message: 'Nope' } })), {
      busy, error, failMessage: 'Fallback', onSuccess,
    });
    expect(error()).toBe('Nope');
    expect(busy()).toBe(false);

    runAction(throwError(() => ({})), { busy, error, failMessage: 'Fallback', onSuccess });
    expect(error()).toBe('Fallback');
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('passes the result to onSuccess', () => {
    const onSuccess = vi.fn();
    runAction(of(42), { busy: signal(false), error: signal(null), failMessage: 'x', onSuccess });
    expect(onSuccess).toHaveBeenCalledWith(42);
  });
});
