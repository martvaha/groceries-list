import { CdkCopyToClipboard } from '@angular/cdk/clipboard';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';

export interface AgentCredentials {
  url: string;
  token: string;
}

export interface AgentTokenDialogData {
  create(name: string): Promise<AgentCredentials>;
}

@Component({
  selector: 'app-agent-token-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CdkCopyToClipboard, MatButtonModule, MatDialogModule, MatFormFieldModule,
    MatIconModule, MatInputModule, MatProgressSpinnerModule,
  ],
  template: `
    <h2 mat-dialog-title aria-live="polite">
      @if (credentials()) {
        <span i18n="@@members.agentAddedTitle">Agent added</span>
      } @else {
        <span i18n="@@members.addAgent">Add agent</span>
      }
    </h2>
    <mat-dialog-content>
      @if (credentials(); as data) {
        <p i18n="@@members.agentSetup">Enter the MCP address and bearer token in your assistant’s settings.</p>
        <mat-form-field>
          <mat-label i18n="@@members.agentUrl">MCP address</mat-label>
          <input matInput readonly [value]="data.url" />
          <button
            matSuffix mat-icon-button
            [cdkCopyToClipboard]="data.url"
            (cdkCopyToClipboardCopied)="copyResult($event)"
            aria-label="Copy address" i18n-aria-label="@@members.agentCopyUrl"
          >
            <mat-icon>content_copy</mat-icon>
          </button>
        </mat-form-field>
        <mat-form-field>
          <mat-label i18n="@@members.agentToken">Token</mat-label>
          <input matInput readonly [value]="data.token" />
          <button
            matSuffix mat-icon-button
            [cdkCopyToClipboard]="data.token"
            (cdkCopyToClipboardCopied)="copyResult($event)"
            aria-label="Copy token" i18n-aria-label="@@members.agentCopyToken"
          >
            <mat-icon>content_copy</mat-icon>
          </button>
        </mat-form-field>
        <div class="notice">
          <mat-icon>lock</mat-icon>
          <div>
            <strong i18n="@@members.agentSaveToken">Copy the token before closing.</strong>
            <p i18n="@@members.agentTokenMessage">You won’t see it again. Anyone with the token can view and change this list.</p>
          </div>
        </div>
      } @else {
        <p i18n="@@members.agentDescription">An agent lets a voice assistant or another app work with this list only. It can view current and past items, add groceries and check items off.</p>
        <p i18n="@@members.agentRevoke">To revoke access, remove the agent from the member list.</p>
        <mat-form-field>
          <mat-label i18n="@@members.agentName">Agent name</mat-label>
          <input matInput #input required maxlength="40" [disabled]="creating()"
            (input)="name.set(input.value.trim())" (keydown.enter)="submit()" />
        </mat-form-field>
        @if (failed()) {
          <p role="alert" i18n="@@members.agentFailed">Failed to add the agent</p>
        }
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      @if (credentials()) {
        <button mat-flat-button mat-dialog-close i18n="@@common.close">Close</button>
      } @else if (creating()) {
        <div class="progress" role="status">
          <mat-spinner diameter="20" aria-hidden="true" />
          <span i18n="@@members.agentCreating">Creating credentials…</span>
        </div>
      } @else {
        <button mat-button mat-dialog-close i18n="@@common.cancel">Cancel</button>
        <button mat-flat-button color="primary" [disabled]="!name()" (click)="submit()" i18n="@@members.addAgent">Add agent</button>
      }
    </mat-dialog-actions>
  `,
  styles: `
    mat-dialog-content {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }

    mat-form-field {
      flex: none;
      min-width: 0;
    }

    p {
      margin: 0;
      font-weight: 400;
    }

    .notice, .progress {
      display: flex;
      gap: 0.75rem;
    }

    .notice mat-icon {
      flex: none;
    }

    .progress {
      align-items: center;
      padding-inline: 1rem;
    }

    [role="alert"] {
      color: var(--mat-sys-error);
    }
  `,
})
export class AgentTokenDialogComponent {
  private readonly data = inject<AgentTokenDialogData>(MAT_DIALOG_DATA);
  private readonly dialog = inject(MatDialogRef<AgentTokenDialogComponent>);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly name = signal('');
  protected readonly creating = signal(false);
  protected readonly failed = signal(false);
  protected readonly credentials = signal<AgentCredentials | null>(null);

  protected async submit(): Promise<void> {
    if (!this.name() || this.creating() || this.credentials()) return;

    this.failed.set(false);
    this.creating.set(true);
    // Keep the one-time token safe from accidental dismissal, including while it is being issued.
    this.dialog.disableClose = true;
    try {
      this.credentials.set(await this.data.create(this.name()));
    } catch {
      this.dialog.disableClose = false;
      this.failed.set(true);
    } finally {
      this.creating.set(false);
    }
  }

  protected copyResult(success: boolean): void {
    const message = success
      ? $localize`:@@members.agentCopied:Copied to clipboard`
      : $localize`:@@members.agentCopyFailed:Couldn’t copy. Select the text and copy it manually.`;
    this.snackBar.open(message, undefined, { duration: success ? 2000 : 5000 });
  }
}
