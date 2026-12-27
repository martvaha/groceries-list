import { CdkCopyToClipboard } from '@angular/cdk/clipboard';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';

export interface AgentTokenDialogData {
  url: string;
  token: string;
}

/** Shows a new agent's address and token. The token cannot be shown again later. */
@Component({
  selector: 'app-agent-token-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CdkCopyToClipboard, MatButtonModule, MatDialogModule, MatFormFieldModule, MatIconModule, MatInputModule],
  template: `
    <h2 mat-dialog-title i18n="@@members.agentAddedTitle">Agent added</h2>
    <mat-dialog-content>
      <p i18n="@@members.agentTokenMessage">
        Copy the token now, it is not shown again. Anyone who has it can see and change this list. Remove the agent to
        end its access.
      </p>
      <mat-form-field>
        <mat-label i18n="@@members.agentUrl">MCP address</mat-label>
        <input matInput readonly [value]="data.url" />
        <button
          matSuffix
          mat-icon-button
          [cdkCopyToClipboard]="data.url"
          aria-label="Copy address"
          i18n-aria-label="@@members.agentCopyUrl"
        >
          <mat-icon>content_copy</mat-icon>
        </button>
      </mat-form-field>
      <mat-form-field>
        <mat-label i18n="@@members.agentToken">Token</mat-label>
        <input matInput readonly [value]="data.token" />
        <button
          matSuffix
          mat-icon-button
          [cdkCopyToClipboard]="data.token"
          aria-label="Copy token"
          i18n-aria-label="@@members.agentCopyToken"
        >
          <mat-icon>content_copy</mat-icon>
        </button>
      </mat-form-field>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-flat-button mat-dialog-close i18n="@@common.close">Close</button>
    </mat-dialog-actions>
  `,
  styles: `
    mat-form-field {
      display: block;
    }
  `,
})
export class AgentTokenDialogComponent {
  protected readonly data = inject<AgentTokenDialogData>(MAT_DIALOG_DATA);
}
