import { WritableSignal } from '@angular/core';
import { Observable } from 'rxjs';
import { apiErrorMessage } from './api-error';

export interface RunActionOptions<T> {
  /**
   * Signal that marks the action as running. Either a boolean flag
   * (`saving`), or an id signal (`deletingId`) together with `id`.
   */
  busy: WritableSignal<boolean> | WritableSignal<string | null>;

  /** The id being worked on. Leave out when `busy` is a boolean flag. */
  id?: string;

  /** Where the failure message goes. Cleared when the action starts. */
  error: WritableSignal<string | null>;

  /** Shown when the server sends no message of its own. */
  failMessage: string;

  /** Runs after `busy` is switched off. */
  onSuccess: (result: T) => void;
}

/**
 * The shared shape of "save", "delete" and "update" buttons: mark busy, clear
 * the old error, send the request, then either switch busy off and call
 * `onSuccess`, or switch busy off and show the failure message.
 *
 *     runAction(this.api.deleteVenue(tournamentId, venueId), {
 *       busy: this.deletingId,
 *       id: venueId,
 *       error: this.error,
 *       failMessage: this.i18n.t('Could not remove this venue.'),
 *       onSuccess: () => this.changed.emit(),
 *     });
 *
 * Validation, building the payload and form resets stay in the component.
 */
export function runAction<T>(request$: Observable<T>, options: RunActionOptions<T>): void {
  const busy = options.busy as WritableSignal<boolean | string | null>;
  const on = options.id ?? true;
  const off = options.id === undefined ? false : null;

  busy.set(on);
  options.error.set(null);

  request$.subscribe({
    next: (result) => {
      busy.set(off);
      options.onSuccess(result);
    },
    error: (err) => {
      options.error.set(apiErrorMessage(err, options.failMessage));
      busy.set(off);
    },
  });
}
