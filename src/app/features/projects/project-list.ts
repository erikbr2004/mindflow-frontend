import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subscription, debounceTime, distinctUntilChanged, filter, map, switchMap } from 'rxjs';
import { ProjectService } from '../../core/api.services';
import { AuthService } from '../../core/auth/auth.service';
import { Page, Project } from '../../core/models';
import { NotifyService } from '../../core/notify.service';
import { Avatar } from '../../shared/badges';
import { ConfirmService } from '../../shared/confirm';
import { EmptyState } from '../../shared/empty-state';
import { HasPermissionDirective } from '../../shared/has-permission.directive';

@Component({
  selector: 'app-project-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatTooltipModule,
    Avatar,
    EmptyState,
    HasPermissionDirective,
  ],
  templateUrl: './project-list.html',
  styleUrl: './project-list.css',
})
export class ProjectListPage {
  private readonly projectService = inject(ProjectService);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(NotifyService);

  protected readonly pageSize = 12;
  protected readonly search = signal('');
  protected readonly onlyMine = signal(false);
  protected readonly pageIndex = signal(0);
  protected readonly page = signal<Page<Project> | null>(null);
  protected readonly loading = signal(false);
  protected readonly myId = computed(() => this.auth.user()?.id ?? null);
  private loading$: Subscription | null = null;

  // The list reloads 300 ms after the user stops typing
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
      const name = this.searchTerm();
      const onlyMine = this.onlyMine();
      const pageIndex = this.pageIndex();
      untracked(() => this.load(name, onlyMine, pageIndex));
    });
  }

  protected isOwner(project: Project): boolean {
    return project.user.id === this.myId();
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.pageIndex.set(0);
  }

  protected setOnlyMine(value: boolean): void {
    this.onlyMine.set(value);
    this.pageIndex.set(0);
  }

  protected onPage(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
  }

  protected remove(project: Project): void {
    this.confirm
      .ask({
        title: 'Excluir projeto?',
        message: `O projeto “${project.name}” e todas as tarefas dele serão excluídos. Não é possível desfazer.`,
        confirmLabel: 'Excluir projeto',
        danger: true,
      })
      .pipe(
        filter(Boolean),
        switchMap(() => this.projectService.delete(project.id)),
      )
      .subscribe({
        next: () => {
          this.notify.success('Projeto excluído');
          this.load(this.searchTerm(), this.onlyMine(), this.pageIndex());
        },
        error: (error: unknown) => this.notify.error(error),
      });
  }

  private load(name: string, onlyMine: boolean, pageIndex: number): void {
    this.loading.set(true);
    // A new search cancels the request still running, so an old answer never replaces a newer one
    this.loading$?.unsubscribe();
    this.loading$ = this.projectService
      .list({
        name,
        ownerId: onlyMine ? (this.myId() ?? undefined) : undefined,
        page: pageIndex,
        size: this.pageSize,
        sort: 'name',
      })
      .subscribe({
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
