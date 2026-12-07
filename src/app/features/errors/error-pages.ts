import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { EmptyState } from '../../shared/empty-state';

// Shown in place of a page the user cannot open (403) or that does not exist (404)

@Component({
  selector: 'app-access-denied',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MatButtonModule, EmptyState],
  template: `
    <div class="page">
      <app-empty-state
        icon="lock"
        title="Você não tem acesso a esta página"
        text="Ela pertence a um projeto de outra equipe ou exige uma permissão que sua conta não tem."
      >
        <a matButton="filled" routerLink="/dashboard">Ir para o Dashboard</a>
      </app-empty-state>
    </div>
  `,
})
export class AccessDeniedPage {}

@Component({
  selector: 'app-not-found',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MatButtonModule, EmptyState],
  template: `
    <div class="page">
      <app-empty-state icon="compass" title="Página não encontrada" text="O endereço não existe ou o registro foi excluído.">
        <a matButton="filled" routerLink="/dashboard">Ir para o Dashboard</a>
      </app-empty-state>
    </div>
  `,
})
export class NotFoundPage {}
