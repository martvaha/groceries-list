import { TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { AgentCredentials, AgentTokenDialogComponent } from './agent-token-dialog.component';

describe('AgentTokenDialogComponent', () => {
  let dialog: MatDialogRef<AgentTokenDialogComponent>;
  let create: jasmine.Spy;
  let element: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { appearance: 'outline', subscriptSizing: 'dynamic' } },
      ],
    });
    create = jasmine.createSpy('create');
    dialog = TestBed.inject(MatDialog).open(AgentTokenDialogComponent, { data: { create }, width: '20rem' });
    TestBed.tick();
    element = document.getElementById(dialog.id)!;
    const input = element.querySelector('input')!;
    input.value = '  Kitchen  ';
    input.dispatchEvent(new Event('input'));
    TestBed.tick();
  });

  afterEach(() => dialog.close());

  it('shows progress until credentials arrive and separates the outlined fields', async () => {
    let finish!: (credentials: AgentCredentials) => void;
    create.and.returnValue(new Promise<AgentCredentials>(resolve => finish = resolve));
    const input = element.querySelector('input')!;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    TestBed.tick();
    expect(create).toHaveBeenCalledOnceWith('Kitchen');
    expect(element.querySelector('mat-spinner')).toBeTruthy();
    expect(dialog.disableClose).toBeTrue();

    const credentials = { url: 'https://example.test/' + 'a'.repeat(70), token: 'b'.repeat(64) };
    finish(credentials);
    await Promise.resolve();
    TestBed.tick();
    expect(element.querySelector('mat-spinner')).toBeNull();
    expect(dialog.disableClose).toBeTrue();
    expect(Array.from(element.querySelectorAll('input[readonly]'), input => (input as HTMLInputElement).value))
      .toEqual([credentials.url, credentials.token]);
    const [address, token] = Array.from(element.querySelectorAll('mat-form-field'));
    expect(token.getBoundingClientRect().top - address.getBoundingClientRect().bottom).toBeGreaterThan(10);
  });

  it('keeps the name and allows retry or cancellation after a failure', async () => {
    create.and.rejectWith(new Error('Unavailable'));
    element.querySelector('button:last-child')!.dispatchEvent(new MouseEvent('click'));
    await Promise.resolve();
    TestBed.tick();
    expect(element.querySelector('[role="alert"]')).toBeTruthy();
    expect(element.querySelector('mat-spinner')).toBeNull();
    expect(element.querySelector('input')!.value).toContain('Kitchen');
    expect(element.querySelector('input')!.disabled).toBeFalse();
    expect(dialog.disableClose).toBeFalse();
  });
});
