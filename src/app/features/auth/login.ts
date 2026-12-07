import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AuthService } from '../../core/auth/auth.service';
import { safeReturnUrl } from '../../core/auth/guards';
import { apiErrorMessage, oauthErrorCode } from '../../core/http';
import { ThemeToggle } from '../../shared/theme-toggle';

@Component({
  selector: 'app-login',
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
        <h1>Entrar</h1>

        @if (notice()) {
          <p class="inline-notice" role="status">{{ notice() }}</p>
        }

        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <mat-form-field>
            <mat-label>Email</mat-label>
            <input matInput type="email" formControlName="email" autocomplete="username" />
            @if (form.controls.email.hasError('required')) {
              <mat-error>Informe o email</mat-error>
            } @else if (form.controls.email.hasError('email')) {
              <mat-error>Email inválido</mat-error>
            }
          </mat-form-field>

          <mat-form-field>
            <mat-label>Senha</mat-label>
            <input matInput type="password" formControlName="password" autocomplete="current-password" />
            @if (form.controls.password.hasError('required')) {
              <mat-error>Informe a senha</mat-error>
            }
          </mat-form-field>

          @if (error()) {
            <p class="inline-error" role="alert">{{ error() }}</p>
          }

          <button matButton="filled" class="submit" type="submit" [disabled]="loading()">
            @if (loading()) {
              <mat-spinner diameter="20" />
            } @else {
              Entrar
            }
          </button>
        </form>

        <p class="switch">Ainda não tem conta? <a routerLink="/cadastro">Criar conta</a></p>
      </section>
    </main>
  `,
})
export class LoginPage {
  // Query parameters (component input binding): the page to return to and why the user is here
  readonly voltar = input<string>();
  readonly sessao = input<string>();
  readonly motivo = input<string>();

  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly notice = computed(() => {
    if (this.sessao() === 'expirada') {
      return 'Sua sessão expirou. Entre de novo.';
    }
    if (this.motivo() === 'email-alterado') {
      return 'Seu email foi alterado. Entre com o novo email.';
    }
    return null;
  });

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { email, password } = this.form.getRawValue();
    this.loading.set(true);
    this.error.set(null);

    this.auth.login(email.trim(), password).subscribe({
      next: () => void this.router.navigateByUrl(safeReturnUrl(this.voltar())),
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(
          oauthErrorCode(error) === 'invalid_grant' ? 'Email ou senha inválidos.' : apiErrorMessage(error),
        );
      },
    });
  }
}
