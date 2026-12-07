import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxChange, MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { forkJoin } from 'rxjs';
import { UserService } from '../../core/api.services';
import { apiErrorMessage, httpStatus } from '../../core/http';
import { Permission, User, UserPayload } from '../../core/models';
import { NotifyService } from '../../core/notify.service';
import { PERMISSION_ACTIONS, PERMISSION_AREAS } from '../../core/permissions';

export interface UserDialogData {
  user: User;
}

// An administrator edits someone else's account (name, email and, optionally, a new password)
@Component({
  selector: 'app-user-edit-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule],
  template: `
    <h2 mat-dialog-title>Editar {{ data.user.name }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content class="fields">
        <mat-form-field>
          <mat-label>Nome</mat-label>
          <input matInput formControlName="name" maxlength="100" />
          @if (form.controls.name.invalid) {
            <mat-error>Use de 3 a 100 caracteres</mat-error>
          }
        </mat-form-field>
        <mat-form-field>
          <mat-label>Email</mat-label>
          <input matInput type="email" formControlName="email" maxlength="150" />
          @if (form.controls.email.hasError('inUse')) {
            <mat-error>{{ form.controls.email.getError('inUse') }}</mat-error>
          } @else if (form.controls.email.invalid) {
            <mat-error>Email inválido</mat-error>
          }
        </mat-form-field>
        <mat-form-field>
          <mat-label>Nova senha</mat-label>
          <input matInput type="password" formControlName="password" autocomplete="new-password" maxlength="72" />
          <mat-hint>Deixe em branco para manter a atual</mat-hint>
          @if (form.controls.password.invalid) {
            <mat-error>Use pelo menos 6 caracteres</mat-error>
          }
        </mat-form-field>
        @if (error()) {
          <p class="inline-error" role="alert">{{ error() }}</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close>Cancelar</button>
        <button matButton="filled" type="submit" [disabled]="saving()">Salvar</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .fields {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding-top: 8px;
    }
  `,
})
export class UserEditDialog {
  protected readonly data = inject<UserDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<UserEditDialog, boolean>>(MatDialogRef);
  private readonly userService = inject(UserService);

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: [this.data.user.name, [Validators.required, Validators.minLength(3), Validators.maxLength(100)]],
    email: [this.data.user.email, [Validators.required, Validators.email, Validators.maxLength(150)]],
    password: ['', [Validators.minLength(6), Validators.maxLength(72)]],
  });
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { name, email, password } = this.form.getRawValue();
    const payload: UserPayload = { name: name.trim(), email: email.trim() };
    if (password) {
      payload.password = password;
    }
    this.saving.set(true);
    this.error.set(null);
    this.userService.update(this.data.user.id, payload).subscribe({
      next: () => this.dialogRef.close(true),
      error: (error: unknown) => {
        this.saving.set(false);
        if (httpStatus(error) === 409) {
          this.form.controls.email.setErrors({ inUse: apiErrorMessage(error) });
          this.form.controls.email.markAsTouched();
        } else {
          this.error.set(apiErrorMessage(error));
        }
      },
    });
  }
}

// Permissions of a user as a grid: Users, Projects and Tasks by Search, Save and Remove.
// Each box is saved as soon as it changes; it takes effect on the user's next login
@Component({
  selector: 'app-permissions-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatCheckboxModule, MatDialogModule, MatProgressBarModule],
  template: `
    <h2 mat-dialog-title>Permissões de {{ data.user.name }}</h2>
    <mat-dialog-content>
      @if (loading()) {
        <mat-progress-bar mode="indeterminate" />
      } @else {
        <table class="grid">
          <thead>
            <tr>
              <th scope="col"><span class="cdk-visually-hidden">Área</span></th>
              @for (action of actions; track action.key) {
                <th scope="col">{{ action.label }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (area of areas; track area.key) {
              <tr>
                <th scope="row">{{ area.label }}</th>
                @for (action of actions; track action.key) {
                  <td>
                    @if (permission(area.key, action.key); as permission) {
                      <mat-checkbox
                        [checked]="granted().has(permission.id)"
                        [disabled]="pending().has(permission.id)"
                        [aria-label]="action.label + ' ' + area.label.toLowerCase()"
                        (change)="toggle(permission, $event)"
                      />
                    }
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
        <p class="note muted small">
          Cada marcação é salva na hora e vale no próximo login de {{ data.user.name }}.
          “Salvar” em Usuários dá acesso à administração.
        </p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton="filled" type="button" mat-dialog-close>Fechar</button>
    </mat-dialog-actions>
  `,
  styles: `
    .grid {
      width: 100%;
      border-collapse: collapse;
    }
    .grid th,
    .grid td {
      padding: 6px 8px;
      border-bottom: 1px solid var(--mf-border);
      text-align: center;
    }
    .grid th[scope='row'] {
      text-align: left;
      font-weight: 600;
    }
    .grid thead th {
      font-size: 0.8rem;
      color: var(--mf-muted);
      font-weight: 600;
    }
    .note {
      margin: 14px 0 0;
    }
  `,
})
export class PermissionsDialog {
  protected readonly data = inject<UserDialogData>(MAT_DIALOG_DATA);
  private readonly userService = inject(UserService);
  private readonly notify = inject(NotifyService);

  protected readonly areas = PERMISSION_AREAS;
  protected readonly actions = PERMISSION_ACTIONS;
  protected readonly all = signal<Permission[]>([]);
  protected readonly granted = signal<Set<number>>(new Set());
  protected readonly pending = signal<Set<number>>(new Set());
  protected readonly loading = signal(true);

  constructor() {
    forkJoin({
      all: this.userService.allPermissions(),
      granted: this.userService.permissions(this.data.user.id),
    }).subscribe({
      next: ({ all, granted }) => {
        this.all.set(all);
        this.granted.set(new Set(granted.map((permission) => permission.id)));
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.notify.error(error);
      },
    });
  }

  protected permission(area: string, action: string): Permission | null {
    return this.all().find((permission) => permission.description === `ROLE_${action}_${area}`) ?? null;
  }

  protected toggle(permission: Permission, change: MatCheckboxChange): void {
    this.pending.update((ids) => new Set(ids).add(permission.id));
    const request = change.checked
      ? this.userService.addPermission(this.data.user.id, permission.id)
      : this.userService.removePermission(this.data.user.id, permission.id);
    request.subscribe({
      next: (permissions) => {
        this.granted.set(new Set(permissions.map((item) => item.id)));
        this.done(permission.id);
      },
      error: (error: unknown) => {
        // Puts the box back as it was
        change.source.checked = !change.checked;
        this.done(permission.id);
        this.notify.error(error);
      },
    });
  }

  private done(id: number): void {
    this.pending.update((ids) => {
      const next = new Set(ids);
      next.delete(id);
      return next;
    });
  }
}
