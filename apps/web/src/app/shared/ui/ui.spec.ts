import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AlertComponent } from './alert';
import { StateMessageComponent } from './state-message';

@Component({
  standalone: true,
  imports: [AlertComponent, StateMessageComponent],
  template: `
    <app-alert id="err" class="py-2">Boom</app-alert>
    <app-alert id="warn" tone="warning">Careful</app-alert>
    <app-state-message id="load" kind="loading" class="py-5">Loading...</app-state-message>
    <app-state-message id="empty" kind="empty">Nothing yet</app-state-message>
  `,
})
class HostComponent {}

describe('shared ui components', () => {
  let el: HTMLElement;

  beforeEach(() => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    el = fixture.nativeElement;
  });

  it('renders app-alert as a danger alert that keeps call-site classes', () => {
    const alert = el.querySelector('#err') as HTMLElement;
    expect(alert.classList.contains('alert')).toBe(true);
    expect(alert.classList.contains('alert-danger')).toBe(true);
    expect(alert.classList.contains('py-2')).toBe(true);
    expect(alert.getAttribute('role')).toBe('alert');
    expect(alert.textContent?.trim()).toBe('Boom');
  });

  it('supports other alert tones', () => {
    const alert = el.querySelector('#warn') as HTMLElement;
    expect(alert.classList.contains('alert-warning')).toBe(true);
    expect(alert.classList.contains('alert-danger')).toBe(false);
  });

  it('renders app-state-message as muted status text', () => {
    const loading = el.querySelector('#load') as HTMLElement;
    expect(loading.classList.contains('text-secondary')).toBe(true);
    expect(loading.classList.contains('py-5')).toBe(true);
    expect(loading.getAttribute('role')).toBe('status');
    expect(loading.getAttribute('aria-live')).toBe('polite');

    const empty = el.querySelector('#empty') as HTMLElement;
    expect(empty.getAttribute('aria-live')).toBeNull();
  });
});
