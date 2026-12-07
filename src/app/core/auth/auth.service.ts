import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, finalize, firstValueFrom, map, shareReplay } from 'rxjs';
import { environment } from '../../../environments/environment';
import { httpStatus } from '../http';

// Logged user, read from the claims of the access token (JWT)
export interface SessionUser {
  id: number;
  name: string;
  email: string;
  authorities: string[];
  scopes: string[];
  expiresAt: number;
}

interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  scope?: string;
}

// Not a secret: only tells the app that a refresh token cookie probably exists, so a page reload tries to renew
// the session and a first visit does not send a refresh request that would always fail
const SESSION_HINT_KEY = 'mindflow.session';

// Session storage:
// - the access token lives only in memory (this service), never in localStorage, where an injected script could read it;
// - the refresh token is the HttpOnly cookie the API sets on /oauth2. JavaScript never sees it: the requests to /oauth2
//   use withCredentials so the browser sends and stores it
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly tokenUrl = `${environment.apiUrl}/oauth2/token`;

  private readonly token = signal<string | null>(null);
  private refreshing: Observable<string> | null = null;

  readonly user = computed(() => {
    const token = this.token();
    return token ? decodeUser(token) : null;
  });
  readonly isLoggedIn = computed(() => this.user() !== null);
  readonly isAdmin = computed(() => this.user()?.authorities.includes('ROLE_SAVE_USER') ?? false);

  get accessToken(): string | null {
    return this.token();
  }

  hasPermission(permission: string): boolean {
    return this.user()?.authorities.includes(permission) ?? false;
  }

  // OAuth2 password flow: the client id and secret go in Basic Auth, the user's email and password in the form body
  login(email: string, password: string): Observable<void> {
    return this.requestToken({ grant_type: 'password', username: email, password }).pipe(map(() => undefined));
  }

  // Gets a new access token with the refresh token cookie. Concurrent callers share the same request
  refresh(): Observable<string> {
    this.refreshing ??= this.requestToken({ grant_type: 'refresh_token' }).pipe(
      finalize(() => (this.refreshing = null)),
      shareReplay(1),
    );
    return this.refreshing;
  }

  // Runs before the first route opens: a page reload keeps the user logged in while the refresh token is valid
  async restoreSession(): Promise<void> {
    if (!readSessionHint()) {
      return;
    }
    try {
      await firstValueFrom(this.refresh());
    } catch (error) {
      // With the API offline (status 0) the cookie may still be valid, so the next reload tries again
      if (httpStatus(error) !== 0) {
        this.clearSession();
      }
    }
  }

  // Revokes the refresh token in the API (which also deletes the cookie) and goes back to the login page
  logout(queryParams?: Record<string, string>): void {
    this.http
      .post(`${environment.apiUrl}/oauth2/revoke`, '', {
        headers: this.clientHeaders(),
        withCredentials: true,
        responseType: 'text',
      })
      .subscribe({ error: () => undefined });
    this.clearSession();
    void this.router.navigate(['/login'], { queryParams });
  }

  // The refresh token was refused (expired, revoked or the user no longer exists). After the new login,
  // the user goes back to the page they were on
  expireSession(): void {
    if (!this.token()) {
      return;
    }
    const current = this.router.url;
    this.clearSession();
    void this.router.navigate(['/login'], { queryParams: { sessao: 'expirada', voltar: current } });
  }

  private requestToken(params: Record<string, string>): Observable<string> {
    const body = new URLSearchParams(params).toString();
    return this.http
      .post<TokenResponse>(this.tokenUrl, body, { headers: this.clientHeaders(), withCredentials: true })
      .pipe(
        map((response) => {
          this.token.set(response.access_token);
          writeSessionHint(true);
          return response.access_token;
        }),
      );
  }

  private clientHeaders(): HttpHeaders {
    const credentials = btoa(`${environment.oauthClientId}:${environment.oauthClientSecret}`);
    return new HttpHeaders({
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    });
  }

  private clearSession(): void {
    this.token.set(null);
    writeSessionHint(false);
  }
}

// Reads the claims the API puts in the JWT: sub (email), user_id, name, authorities and scope
function decodeUser(token: string): SessionUser | null {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(payload), (char) => char.charCodeAt(0));
    const claims = JSON.parse(new TextDecoder().decode(bytes));
    const scope: unknown = claims.scope;
    return {
      id: Number(claims.user_id),
      name: String(claims.name ?? ''),
      email: String(claims.sub ?? ''),
      authorities: Array.isArray(claims.authorities) ? claims.authorities.map(String) : [],
      scopes: Array.isArray(scope) ? scope.map(String) : String(scope ?? '').split(' ').filter(Boolean),
      expiresAt: Number(claims.exp) * 1000,
    };
  } catch {
    return null;
  }
}

function readSessionHint(): boolean {
  try {
    return localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

function writeSessionHint(active: boolean): void {
  try {
    if (active) {
      localStorage.setItem(SESSION_HINT_KEY, '1');
    } else {
      localStorage.removeItem(SESSION_HINT_KEY);
    }
  } catch {
    // Storage blocked: the session still works, it just will not survive a page reload
  }
}
