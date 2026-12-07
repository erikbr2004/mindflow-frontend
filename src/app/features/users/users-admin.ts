import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subscription, debounceTime, distinctUntilChanged, filter, map, switchMap } from 'rxjs';
import { UserService } from '../../core/api.services';
import { AuthService } from '../../core/auth/auth.service';
import { Page, User } from '../../core/models';
import { NotifyService } from '../../core/notify.service';
import { Avatar } from '../../shared/badges';
import { ConfirmService } from '../../shared/confirm';
import { EmptyState } from '../../shared/empty-state';
import { PermissionsDialog, UserEditDialog } from './user-dialogs';

// Administration (ROLE_SAVE_USER): every account, its permissions and removal
@Component({
  selector: 'app-users-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatTableModule,
    MatTooltipModule,
    Avatar,
    EmptyState,
  ],
  template: `
    @if (loading()) {
      <mat-progress-bar mode="indeterminate" class="loading-bar" />
    }
    <div class="page">
      <header class="page-header">
        <div>
          <h1>Usuários</h1>
          <p class="page-subtitle">Contas do MindFlow e o que cada pessoa pode fazer.</p>
        </div>
      </header>

      <mat-form-field class="search" subscriptSizing="dynamic">
        <mat-label>Buscar por nome ou email</mat-label>
        <mat-icon matPrefix svgIcon="search" />
        <input matInput [value]="search()" (input)="onSearch($any($event.target).value)" />
      </mat-form-field>

      @if (page(); as page) {
        @if (page.content.length > 0) {
          <div class="table-wrap">
            <table mat-table [dataSource]="page.content">
              <ng-container matColumnDef="name">
                <th mat-header-cell *matHeaderCellDef>Nome</th>
                <td mat-cell *matCellDef="let user">
                  <span class="who">
                    <app-avatar [name]="user.name" />
                    {{ user.name }}
                    @if (user.id === myId()) {
                      <span class="mf-chip chip-brand">Você</span>
                    }
                  </span>
                </td>
              </ng-container>
              <ng-container matColumnDef="email">
                <th mat-header-cell *matHeaderCellDef>Email</th>
                <td mat-cell *matCellDef="let user">{{ user.email }}</td>
              </ng-container>
              <ng-container matColumnDef="actions">
                <th mat-header-cell *matHeaderCellDef><span class="cdk-visually-hidden">Ações</span></th>
                <td mat-cell *matCellDef="let user" class="actions">
                  <button matIconButton type="button" matTooltip="Editar" [attr.aria-label]="'Editar ' + user.name" (click)="edit(user)">
                    <mat-icon svgIcon="edit" />
                  </button>
                  <button
                    matIconButton
                    type="button"
                    matTooltip="Permissões"
                    [attr.aria-label]="'Permissões de ' + user.name"
                    (click)="openPermissions(user)"
                  >
                    <mat-icon svgIcon="key" />
                  </button>
                  @if (canRemove() && user.id !== myId()) {
                    <button
                      matIconButton
                      type="button"
                      matTooltip="Excluir"
                      [attr.aria-label]="'Excluir ' + user.name"
                      (click)="remove(user)"
                    >
                      <mat-icon svgIcon="delete" />
                    </button>
                  }
                </td>
              </ng-container>
              <tr mat-header-row *matHeaderRowDef="columns"></tr>
              <tr mat-row *matRowDef="let user; columns: columns"></tr>
            </table>
          </div>
          <mat-paginator
            [length]="page.page.totalElements"
            [pageIndex]="pageIndex()"
            [pageSize]="pageSize"
            [hidePageSize]="true"
            (page)="onPage($event)"
          />
        } @else {
          <app-empty-state icon="search" title="Nenhum usuário encontrado" text="Tente outro nome ou email." />
        }
      }
    </div>
  `,
  styles: `
    .search {
      width: min(100%, 420px);
    }
    .table-wrap {
      overflow-x: auto;
      border: 1px solid var(--mf-border);
      border-radius: var(--mf-radius);
      background: var(--mf-panel);
    }
    table {
      width: 100%;
    }
    .who {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      white-space: nowrap;
    }
    .actions {
      width: 1%;
      white-space: nowrap;
      text-align: right;
    }
  `,
})
export class UsersAdminPage {
  private readonly userService = inject(UserService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(NotifyService);
  private readonly router = inject(Router);

  protected readonly columns = ['name', 'email', 'actions'];
  protected readonly pageSize = 10;
  protected readonly search = signal('');
  protected readonly pageIndex = signal(0);
  protected readonly page = signal<Page<User> | null>(null);
  protected readonly loading = signal(false);
  protected readonly myId = computed(() => this.auth.user()?.id ?? null);
  protected readonly canRemove = computed(() => this.auth.hasPermission('ROLE_REMOVE_USER'));
  private loading$: Subscription | null = null;

  private readonly searchTerm = toSignal(
    toObservable(this.search).pipe(
      debounceTime(300),
      map((value) => value.trim()),
      distinctUntilChanged(),
    ),
    { initialValue: '' },
  );

  constructor() {
    effect(() => {
      const term = this.searchTerm();
      const pageIndex = this.pageIndex();
      untracked(() => this.load(term, pageIndex));
    });
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.pageIndex.set(0);
  }

  protected onPage(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
  }

  // Your own account is edited in Meu perfil, which also handles an email change
  protected edit(user: User): void {
    if (user.id === this.myId()) {
      void this.router.navigate(['/perfil']);
      return;
    }
    this.dialog
      .open(UserEditDialog, { data: { user }, width: '480px', maxWidth: '92vw' })
      .afterClosed()
      .pipe(filter((saved) => saved === true))
      .subscribe(() => {
        this.notify.success('Usuário salvo');
        this.reload();
      });
  }

  protected openPermissions(user: User): void {
    this.dialog.open(PermissionsDialog, { data: { user }, width: '520px', maxWidth: '92vw' });
  }

  protected remove(user: User): void {
    this.confirm
      .ask({
        title: `Excluir ${user.name}?`,
        message:
          `A conta de ${user.name} será excluída.\n` +
          `Os projetos dos quais ${user.name} é dono também serão excluídos, com todas as tarefas. ` +
          'Nos outros projetos, as tarefas atribuídas ficam sem responsável. Não é possível desfazer.',
        confirmLabel: 'Excluir usuário',
        danger: true,
      })
      .pipe(
        filter(Boolean),
        switchMap(() => this.userService.delete(user.id)),
      )
      .subscribe({
        next: () => {
          this.notify.success('Usuário excluído');
          this.reload();
        },
        error: (error: unknown) => this.notify.error(error),
      });
  }

  private reload(): void {
    this.load(this.searchTerm(), this.pageIndex());
  }

  private load(term: string, pageIndex: number): void {
    this.loading.set(true);
    const filters = term.includes('@') ? { email: term } : { name: term };
    // A new search cancels the request still running, so an old answer never replaces a newer one
    this.loading$?.unsubscribe();
    this.loading$ = this.userService.list({ ...filters, page: pageIndex, size: this.pageSize, sort: 'name' }).subscribe({
      next: (page) => {
        this.page.set(page);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.notify.error(error);
      },
    });
  }
}
