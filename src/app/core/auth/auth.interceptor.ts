import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

// Every request to the API:
// - asks for messages in Portuguese (Accept-Language), which the API answers with messages_pt_BR.properties;
// - carries the access token (Authorization: Bearer). On a 401, the token expired or the API restarted with a new
//   signing key: it renews the token once with the refresh token cookie and repeats the request
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith(environment.apiUrl)) {
    return next(request);
  }

  const auth = inject(AuthService);
  const localized = request.clone({ setHeaders: { 'Accept-Language': 'pt-BR' } });

  // The OAuth2 endpoints authenticate the client with Basic Auth (see AuthService)
  if (request.url.startsWith(`${environment.apiUrl}/oauth2/`)) {
    return next(localized);
  }

  const token = auth.accessToken;
  if (!token) {
    return next(localized);
  }

  return next(withToken(localized, token)).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401) {
        return throwError(() => error);
      }
      return auth.refresh().pipe(
        catchError(() => {
          auth.expireSession();
          return throwError(() => error);
        }),
        switchMap((newToken) => next(withToken(localized, newToken))),
      );
    }),
  );
};

function withToken(request: HttpRequest<unknown>, token: string): HttpRequest<unknown> {
  return request.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
}
