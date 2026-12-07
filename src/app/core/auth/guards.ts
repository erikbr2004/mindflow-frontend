import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

// Pages that need a logged user. The original address goes along, so the login can return to it
export const authGuard: CanActivateFn = (_route, state) => {
  if (inject(AuthService).isLoggedIn()) {
    return true;
  }
  return inject(Router).createUrlTree(['/login'], { queryParams: { voltar: state.url } });
};

// Login and sign up: a logged user goes straight to the dashboard
export const guestGuard: CanActivateFn = () => {
  return inject(AuthService).isLoggedIn() ? inject(Router).createUrlTree(['/dashboard']) : true;
};

// Pages that need a permission, given in the route data, e.g. { permission: 'ROLE_SAVE_USER' }.
// It only avoids opening a page that would fail: the API checks every request again
export const permissionGuard: CanActivateFn = (route) => {
  const permission = route.data['permission'] as string;
  if (inject(AuthService).hasPermission(permission)) {
    return true;
  }
  return inject(Router).createUrlTree(['/acesso-negado']);
};

// Only addresses inside the app are accepted as the page to return to after the login
export function safeReturnUrl(value: string | null | undefined): string {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/dashboard';
}
