import { HttpErrorResponse, HttpParams } from '@angular/common/http';

// Builds the query string of a filter, leaving out empty values
export function toParams(filter: object): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(filter)) {
    if (value === undefined || value === null || value === '') {
      continue;
    }
    if (Array.isArray(value)) {
      for (const item of value) {
        params = params.append(key, String(item));
      }
    } else {
      params = params.set(key, String(value));
    }
  }
  return params;
}

interface OAuthError {
  error: string;
  error_description?: string;
}

function isOAuthError(body: unknown): body is OAuthError {
  return typeof body === 'object' && body !== null && typeof (body as OAuthError).error === 'string';
}

// The OAuth2 error code of a failed call to /oauth2/token, e.g. invalid_grant
export function oauthErrorCode(error: unknown): string | null {
  return error instanceof HttpErrorResponse && isOAuthError(error.error) ? error.error.error : null;
}

export function httpStatus(error: unknown): number | null {
  return error instanceof HttpErrorResponse ? error.status : null;
}

// Message to show for a failed request. API errors come as [{ mensagemUser, mensagemDev }];
// the interceptor asks for them in Portuguese (Accept-Language: pt-BR)
export function apiErrorMessage(error: unknown, fallback = 'Não foi possível concluir a operação.'): string {
  if (!(error instanceof HttpErrorResponse)) {
    return fallback;
  }
  if (error.status === 0) {
    return 'Não foi possível falar com o servidor. Confira se a API está rodando.';
  }

  const body: unknown = error.error;
  if (Array.isArray(body)) {
    const messages = body
      .map((item: unknown) => (item as { mensagemUser?: unknown } | null)?.mensagemUser)
      .filter((message): message is string => typeof message === 'string' && message.length > 0);
    if (messages.length > 0) {
      return messages.join(' ');
    }
  }
  if (isOAuthError(body) && body.error === 'invalid_grant') {
    return 'Email ou senha inválidos.';
  }

  switch (error.status) {
    case 401:
      return 'Sua sessão expirou. Entre de novo.';
    case 403:
      return 'Você não tem permissão para esta operação.';
    case 404:
      return 'Registro não encontrado.';
    default:
      return fallback;
  }
}
