import { Component, inject } from '@angular/core';
import {
  MAT_DIALOG_DATA,
  MatDialogConfig,
  MatDialogRef,
  MatDialogTitle,
  MatDialogContent,
  MatDialogActions,
  MatDialogClose,
} from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';

export interface InputDialogConfig extends MatDialogConfig {
  data: {
    placeholder: string;
    title?: string;
    actionLabel?: string;
    initialValue?: string;
  };
}

@Component({
  standalone: true,
  imports: [
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatButtonModule,
    MatInputModule,
    MatFormFieldModule,
  ],
  template: `
    @if (data.title) {
      <h1 mat-dialog-title>{{ data.title }}</h1>
    }
    <form (submit)="$event.preventDefault(); save()">
      <mat-dialog-content>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>{{ data.placeholder }}</mat-label>
          <input matInput #input required [value]="value" (input)="value = input.value" />
        </mat-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        @if (data.initialValue !== undefined) {
          <button type="button" mat-button mat-dialog-close i18n="@@common.cancel">Cancel</button>
        }
        <button type="submit" mat-flat-button color="primary" [disabled]="!canSave">
          {{ actionLabel }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: ['mat-form-field { width: 100%; }'],
})
export class InputDialogComponent {
  dialogRef = inject<MatDialogRef<InputDialogComponent, string>>(MatDialogRef);
  data = inject<InputDialogConfig['data']>(MAT_DIALOG_DATA);
  value = this.data.initialValue ?? '';
  actionLabel = this.data.actionLabel || $localize`:confirm|@@common.ok:OK`;

  get canSave() {
    const name = this.value.trim();
    return name.length > 0 && name !== this.data.initialValue;
  }

  save() {
    if (this.canSave) this.dialogRef.close(this.value.trim());
  }
}
