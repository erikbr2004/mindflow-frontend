import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { switchMap } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { UserService } from '../../core/api.services';
import { apiErrorMessage, httpStatus } from '../../core/http';
import { NotifyService } from '../../core/notify.service';
import { ThemeToggle } from '../../shared/theme-toggle';
import { passwordsMatch } from '../../shared/validators';

// Same rules as the API (UserModel): name 3 to 100, email up to 150, password 6 to 72
@Component({
  selector: 'app-signup',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    ThemeToggle,
  ],
  template: `
    <main class="auth-page">
      <app-theme-toggle class="auth-theme-toggle" />
      <section class="auth-card">
        <span class="brand"><span class="brand-mark"><mat-icon svgIcon="logo" /></span>MindFlow</span>
        <h1>Criar conta</h1>

        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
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
            @if (form.controls.email.hasError('required')) {
              <mat-error>Informe o email</mat-error>
            } @else if (form.controls.email.hasError('email')) {
              <mat-error>Email inválido</mat-error>
            } @else if (form.controls.email.hasError('inUse')) {
              <mat-error>{{ form.controls.email.getError('inUse') }}</mat-error>
            }
          </mat-form-field>

          <mat-form-field>
            <mat-label>Senha</mat-label>
            <input matInput type="password" formControlName="password" autocomplete="new-password" maxlength="72" />
            <mat-hint>Mínimo de 6 caracteres</mat-hint>
            @if (form.controls.password.hasError('required')) {
              <mat-error>Informe uma senha</mat-error>
            } @else if (form.controls.password.hasError('minlength')) {
              <mat-error>Use pelo menos 6 caracteres</mat-error>
            }
          </mat-form-field>

          <mat-form-field>
            <mat-label>Confirmar senha</mat-label>
            <input matInput type="password" formControlName="confirmation" autocomplete="new-password" />
            @if (form.controls.confirmation.hasError('required')) {
              <mat-error>Repita a senha</mat-error>
            }
          </mat-form-field>
          @if (form.hasError('passwordMismatch') && form.controls.confirmation.touched) {
            <p class="inline-error" role="alert">As senhas não conferem</p>
          }

          <button matButton="filled" class="submit" type="submit" [disabled]="loading()">
            @if (loading()) {
              <mat-spinner diameter="20" />
            } @else {
              Criar conta
            }
          </button>
        </form>

        <p class="switch">Já tem conta? <a routerLink="/login">Entrar</a></p>
      </section>
    </main>
  `,
})
export class SignupPage {
  private readonly users = inject(UserService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notify = inject(NotifyService);

  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(100)]],
      email: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
      password: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(72)]],
      confirmation: ['', Validators.required],
    },
    { validators: passwordsMatch },
  );
  protected readonly loading = signal(false);

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { name, email, password } = this.form.getRawValue();
    this.loading.set(true);

    // Creates the account, then logs in with it
    this.users
      .create({ name: name.trim(), email: email.trim(), password })
      .pipe(switchMap(() => this.auth.login(email.trim(), password)))
      .subscribe({
        next: () => {
          this.notify.success('Conta criada. Boas-vindas ao MindFlow!');
          void this.router.navigateByUrl('/dashboard');
        },
        error: (error: unknown) => {
          this.loading.set(false);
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
