import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AlertComponent } from './alert';
import { StateMessageComponent } from './state-message';
import { StatusBadgeComponent } from './status-badge';

@Component({
  standalone: true,
  imports: [AlertComponent, StateMessageComponent, StatusBadgeComponent],
  template: `
    <app-alert id="err" class="py-2">Boom</app-alert>
    <app-alert id="warn" tone="warning">Careful</app-alert>
    <app-state-message id="load" kind="loading" class="py-5">Loading...</app-state-message>
    <app-state-message id="empty" kind="empty">Nothing yet</app-state-message>
    <app-status-badge id="b1" tone="warning" pill class="ms-1 border">Preview</app-status-badge>
    <app-status-badge id="b2">Default</app-status-badge>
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

  it('renders app-status-badge as a Bootstrap badge', () => {
    const badge = el.querySelector('#b1') as HTMLElement;
    expect(badge.classList.contains('badge')).toBe(true);
    expect(badge.classList.contains('text-bg-warning')).toBe(true);
    expect(badge.classList.contains('rounded-pill')).toBe(true);
    expect(badge.classList.contains('ms-1')).toBe(true);
    expect(badge.classList.contains('border')).toBe(true);

    const plain = el.querySelector('#b2') as HTMLElement;
    expect(plain.classList.contains('text-bg-secondary')).toBe(true);
    expect(plain.classList.contains('rounded-pill')).toBe(false);
  });
});
