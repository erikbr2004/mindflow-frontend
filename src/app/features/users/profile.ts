import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { UserService } from '../../core/api.services';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage, httpStatus } from '../../core/http';
import { UserPayload } from '../../core/models';
import { NotifyService } from '../../core/notify.service';
import { describePermission } from '../../core/permissions';
import { Avatar } from '../../shared/badges';
import { PendingChanges } from '../../shared/confirm';
import { passwordsMatch } from '../../shared/validators';

// The logged user's own account. The password is optional: left empty, the current one stays
@Component({
  selector: 'app-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatProgressBarModule, Avatar],
  template: `
    @if (loading()) {
      <mat-progress-bar mode="indeterminate" class="loading-bar" />
    }
    <div class="page narrow">
      <header class="page-header">
        <div class="identity">
          @if (auth.user(); as user) {
            <app-avatar [name]="user.name" [size]="56" />
          }
          <div>
            <h1>Meu perfil</h1>
            <p class="page-subtitle">{{ auth.isAdmin() ? 'Administrador' : 'Usuário' }}</p>
          </div>
        </div>
      </header>

      <form class="panel form" [formGroup]="form" (ngSubmit)="save()" novalidate>
        <mat-form-field>
          <mat-label>Nome</mat-label>
          <input matInput formControlName="name" autocomplete="name" maxlength="100" />
          @if (form.controls.name.hasError('required')) {
            <mat-error>Informe seu nome</mat-error>
          } @else if (form.controls.name.hasError('minlength')) {
            <mat-error>Use pelo menos 3 caracteres</mat-error>
          }
        </mat-form-field>

        <mat-form-field>
          <mat-label>Email</mat-label>
          <input matInput type="email" formControlName="email" autocomplete="email" maxlength="150" />
          <mat-hint>Se trocar o email, você vai entrar de novo com o novo endereço.</mat-hint>
          @if (form.controls.email.hasError('required')) {
            <mat-error>Informe o email</mat-error>
          } @else if (form.controls.email.hasError('email')) {
            <mat-error>Email inválido</mat-error>
          } @else if (form.controls.email.hasError('inUse')) {
            <mat-error>{{ form.controls.email.getError('inUse') }}</mat-error>
          }
        </mat-form-field>

        <div class="passwords">
          <mat-form-field>
            <mat-label>Nova senha</mat-label>
            <input matInput type="password" formControlName="password" autocomplete="new-password" maxlength="72" />
            <mat-hint>Deixe em branco para manter a atual</mat-hint>
            @if (form.controls.password.hasError('minlength')) {
              <mat-error>Use pelo menos 6 caracteres</mat-error>
            }
          </mat-form-field>
          <mat-form-field>
            <mat-label>Confirmar nova senha</mat-label>
            <input matInput type="password" formControlName="confirmation" autocomplete="new-password" />
          </mat-form-field>
        </div>
        @if (form.hasError('passwordMismatch') && form.controls.confirmation.touched) {
          <p class="inline-error" role="alert">As senhas não conferem</p>
        }

        <div class="form-actions">
          <button matButton="filled" type="submit" [disabled]="saving() || loading()">Salvar perfil</button>
        </div>
      </form>

      <section class="panel">
        <h2 class="panel-title">O que você pode fazer</h2>
        <ul class="permissions">
          @for (permission of permissions(); track permission) {
            <li class="mf-chip chip-plain">{{ permission }}</li>
          }
        </ul>
        <p class="muted small">As permissões são definidas por um administrador.</p>
      </section>
    </div>
  `,
  styles: `
    .narrow {
      max-width: 760px;
    }
    .identity {
      display: flex;
      align-items: center;
      gap: 16px;
    }
    .form {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .passwords {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
      gap: 0 16px;
    }
    .permissions {
      list-style: none;
      margin: 0 0 12px;
      padding: 0;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
  `,
})
export class ProfilePage implements PendingChanges {
  protected readonly auth = inject(AuthService);
  private readonly userService = inject(UserService);
  private readonly notify = inject(NotifyService);

  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(100)]],
      email: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
      password: ['', [Validators.minLength(6), Validators.maxLength(72)]],
      confirmation: [''],
    },
    { validators: passwordsMatch },
  );
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly permissions = computed(() => (this.auth.user()?.authorities ?? []).map(describePermission));
  private originalEmail = '';
  private leaving = false;

  constructor() {
    const id = this.auth.user()?.id;
    if (id !== undefined) {
      this.userService.get(id).subscribe({
        next: (user) => {
          this.originalEmail = user.email;
          this.form.reset({ name: user.name, email: user.email, password: '', confirmation: '' });
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.notify.error(error);
        },
      });
    }
  }

  hasPendingChanges(): boolean {
    return this.form.dirty && !this.leaving;
  }

  protected save(): void {
    const id = this.auth.user()?.id;
    if (this.form.invalid || id === undefined) {
      this.form.markAllAsTouched();
      return;
    }
    const { name, email, password } = this.form.getRawValue();
    const payload: UserPayload = { name: name.trim(), email: email.trim() };
    if (password) {
      payload.password = password;
    }

    this.saving.set(true);
    this.userService.update(id, payload).subscribe({
      next: (user) => {
        this.saving.set(false);
        if (user.email !== this.originalEmail) {
          // The session is renewed by email, so a new email needs a new login
          this.leaving = true;
          this.notify.success('Email alterado. Entre de novo com o novo email.');
          this.auth.logout({ motivo: 'email-alterado' });
          return;
        }
        this.form.reset({ name: user.name, email: user.email, password: '', confirmation: '' });
        this.notify.success('Perfil salvo');
        // A new access token brings the new name to the menu
        this.auth.refresh().subscribe({ error: () => undefined });
      },
      error: (error: unknown) => {
        this.saving.set(false);
        if (httpStatus(error) === 409) {
          this.form.controls.email.setErrors({ inUse: apiErrorMessage(error) });
          this.form.controls.email.markAsTouched();
        } else {
          this.notify.error(error);
        }
      },
    });
  }
}
