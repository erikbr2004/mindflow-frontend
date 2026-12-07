import { ChangeDetectionStrategy, Component, Injectable, inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { Observable, map } from 'rxjs';
import { AuthService } from '../core/auth/auth.service';

export interface ConfirmData {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
}

@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatDialogModule, MatButtonModule],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>
      <p class="message">{{ data.message }}</p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton mat-dialog-close>Cancelar</button>
      <button matButton="filled" [class.danger-button]="data.danger" [mat-dialog-close]="true">
        {{ data.confirmLabel ?? 'Confirmar' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `.message { margin: 0; white-space: pre-line; }`,
})
export class ConfirmDialog {
  protected readonly data = inject<ConfirmData>(MAT_DIALOG_DATA);
}

// Confirmation before deleting or discarding something; emits true when the user confirms
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly dialog = inject(MatDialog);

  ask(data: ConfirmData): Observable<boolean> {
    return this.dialog
      .open(ConfirmDialog, { data, width: '460px', maxWidth: '92vw' })
      .afterClosed()
      .pipe(map((result) => result === true));
  }
}

// Forms implement it, so leaving the page with unsaved changes asks for confirmation first
export interface PendingChanges {
  hasPendingChanges(): boolean;
}

// No question after Sair or an expired session: the session is already gone, so staying on the form would not work
export const pendingChangesGuard: CanDeactivateFn<PendingChanges> = (component) => {
  if (!component.hasPendingChanges() || !inject(AuthService).isLoggedIn()) {
    return true;
  }
  return inject(ConfirmService).ask({
    title: 'Sair sem salvar?',
    message: 'As alterações feitas neste formulário serão perdidas.',
    confirmLabel: 'Sair sem salvar',
    danger: true,
  });
};
