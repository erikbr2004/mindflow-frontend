import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { apiErrorMessage, httpStatus } from './http';

// Short messages at the bottom of the screen (snack bars)
@Injectable({ providedIn: 'root' })
export class NotifyService {
  private readonly snackBar = inject(MatSnackBar);
  private readonly router = inject(Router);

  success(message: string): void {
    this.snackBar.open(message, 'OK', { duration: 3500, panelClass: 'snack-success' });
  }

  error(error: unknown, fallback?: string): void {
    this.snackBar.open(apiErrorMessage(error, fallback), 'Fechar', { duration: 7000, panelClass: 'snack-error' });
  }

  // A page opened by its address failed to load its record: shows the access denied or not found page in its place,
  // keeping the address in the browser
  loadError(error: unknown): void {
    const status = httpStatus(error);
    if (status === 403) {
      void this.router.navigate(['/acesso-negado'], { skipLocationChange: true });
    } else if (status === 404) {
      void this.router.navigate(['/nao-encontrado'], { skipLocationChange: true });
    } else if (status !== 401) {
      this.error(error, 'Não foi possível carregar os dados.');
    }
  }
}
