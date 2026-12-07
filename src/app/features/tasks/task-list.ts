import { BreakpointObserver } from '@angular/cdk/layout';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { Sort, SortDirection } from '@angular/material/sort';
import { Subscription, debounceTime, distinctUntilChanged, filter, forkJoin, map, switchMap } from 'rxjs';
import { ProjectService, TaskService, UserService } from '../../core/api.services';
import { fromIsoDate, toIsoDate } from '../../core/dates';
import {
  PRIORITY_LABELS,
  Page,
  Project,
  STATUS_CSS,
  STATUS_PLURAL_LABELS,
  TASK_PRIORITIES,
  TASK_STATUSES,
  Task,
  TaskFilter,
  TaskPriority,
  TaskStatus,
  TaskSummary,
  User,
  isTaskPriority,
  isTaskStatus,
} from '../../core/models';
import { NotifyService } from '../../core/notify.service';
import { ConfirmService } from '../../shared/confirm';
import { EmptyState } from '../../shared/empty-state';
import { HasPermissionDirective } from '../../shared/has-permission.directive';
import { TaskStatusChange, TaskTable } from '../../shared/task-table/task-table';

const PAGE_SIZES = [10, 20, 50];

// State of the page, read from the URL (/tarefas?status=PENDENTE&projectId=1...), so filters survive a reload
// and can be bookmarked or shared
interface TaskQuery {
  title: string;
  status: TaskStatus | null;
  overdue: boolean;
  priority: TaskPriority | null;
  projectId: number | null;
  userId: number | null;
  dueDateFrom: string | null;
  dueDateTo: string | null;
  page: number;
  size: number;
  sort: string | null;
}

type QueryPatch = Partial<Record<keyof TaskQuery, string | number | boolean | null>>;

function readQuery(params: ParamMap): TaskQuery {
  const id = (key: string): number | null => {
    const value = params.get(key);
    return value && /^\d+$/.test(value) ? Number(value) : null;
  };
  const date = (key: string): string | null => {
    const value = params.get(key);
    return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
  };
  const status = params.get('status');
  const priority = params.get('priority');
  const size = id('size');
  return {
    title: params.get('title') ?? '',
    status: isTaskStatus(status) ? status : null,
    overdue: params.get('overdue') === 'true',
    priority: isTaskPriority(priority) ? priority : null,
    projectId: id('projectId'),
    userId: id('userId'),
    dueDateFrom: date('dueDateFrom'),
    dueDateTo: date('dueDateTo'),
    page: id('page') ?? 0,
    size: size !== null && PAGE_SIZES.includes(size) ? size : PAGE_SIZES[0],
    sort: params.get('sort'),
  };
}

@Component({
  selector: 'app-task-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    MatButtonModule,
    MatChipsModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatSelectModule,
    EmptyState,
    HasPermissionDirective,
    TaskTable,
  ],
  templateUrl: './task-list.html',
  styleUrl: './task-list.css',
})
export class TaskListPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly taskService = inject(TaskService);
  private readonly projectService = inject(ProjectService);
  private readonly userService = inject(UserService);
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(NotifyService);

  protected readonly pageSizes = PAGE_SIZES;
  protected readonly priorities = TASK_PRIORITIES;
  protected readonly priorityLabels = PRIORITY_LABELS;

  protected readonly query = toSignal(this.route.queryParamMap.pipe(map(readQuery)), { requireSync: true });
  protected readonly result = signal<Page<Task> | null>(null);
  protected readonly summary = signal<TaskSummary | null>(null);
  protected readonly loading = signal(false);
  protected readonly projects = signal<Project[]>([]);
  protected readonly people = signal<User[]>([]);
  protected readonly titleInput = signal(this.query().title);
  private loading$: Subscription | null = null;

  protected readonly isMobile = toSignal(
    inject(BreakpointObserver)
      .observe('(max-width: 767.98px)')
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );

  // Quick filters with the count of each status, which respects the other filters
  protected readonly quickFilters = computed(() => {
    const summary = this.summary();
    return [
      { value: 'all', label: 'Todas', css: null, count: summary?.total ?? null },
      ...TASK_STATUSES.map((status) => ({
        value: status,
        label: STATUS_PLURAL_LABELS[status],
        css: STATUS_CSS[status],
        count: summary?.byStatus[status] ?? null,
      })),
      { value: 'overdue', label: 'Atrasadas', css: 'atr', count: summary?.overdue ?? null },
    ];
  });

  protected readonly selectedQuickFilter = computed(() => {
    const query = this.query();
    return query.overdue ? 'overdue' : (query.status ?? 'all');
  });

  protected readonly sortActive = computed(() => this.query().sort?.split(',')[0] ?? '');
  protected readonly sortDirection = computed<SortDirection>(() => {
    const direction = this.query().sort?.split(',')[1];
    return direction === 'asc' || direction === 'desc' ? direction : '';
  });
  protected readonly fromDate = computed(() => fromIsoDate(this.query().dueDateFrom));
  protected readonly toDate = computed(() => fromIsoDate(this.query().dueDateTo));
  // On phones the filters stay behind a button, which shows how many are active (the status chips stay visible)
  protected readonly filtersOpen = signal(false);
  protected readonly activeFilters = computed(() => {
    const query = this.query();
    return [
      query.title,
      query.projectId,
      query.priority,
      query.userId,
      query.dueDateFrom ?? query.dueDateTo,
    ].filter((value) => value !== null && value !== '').length;
  });

  protected readonly hasFilters = computed(() => {
    const query = this.query();
    return !!(
      query.title ||
      query.status ||
      query.overdue ||
      query.priority ||
      query.projectId !== null ||
      query.userId !== null ||
      query.dueDateFrom ||
      query.dueDateTo
    );
  });

  constructor() {
    effect(() => {
      const query = this.query();
      untracked(() => this.load(query));
    });

    // The browser back and forward buttons change the URL: the search box follows it
    effect(() => {
      const title = this.query().title;
      untracked(() => {
        if (this.titleInput().trim() !== title) {
          this.titleInput.set(title);
        }
      });
    });

    // The title search goes to the URL 350 ms after the user stops typing
    toObservable(this.titleInput)
      .pipe(
        debounceTime(350),
        map((value) => value.trim()),
        distinctUntilChanged(),
        filter((value) => value !== this.query().title),
        takeUntilDestroyed(),
      )
      .subscribe((value) => this.update({ title: value || null }));

    this.projectService.list({ size: 200, sort: 'name' }).subscribe({
      next: (page) => this.projects.set(page.content),
      error: () => this.projects.set([]),
    });
    // Without permission to search users, the responsible filter is just not shown
    this.userService.list({ size: 200, sort: 'name' }).subscribe({
      next: (page) => this.people.set(page.content),
      error: () => this.people.set([]),
    });
  }

  // Changes the URL; a filter change goes back to the first page
  protected update(patch: QueryPatch, keepPage = false): void {
    const queryParams: Record<string, string | number | boolean | null> = keepPage ? { ...patch } : { ...patch, page: null };
    void this.router.navigate([], { relativeTo: this.route, queryParams, queryParamsHandling: 'merge' });
  }

  protected setQuickFilter(value: string | null | undefined): void {
    if (!value) {
      return;
    }
    if (value === 'overdue') {
      this.update({ overdue: true, status: null });
    } else {
      this.update({ overdue: null, status: value === 'all' ? null : value });
    }
  }

  protected setFrom(date: Date | null): void {
    this.update({ dueDateFrom: date ? toIsoDate(date) : null });
  }

  protected setTo(date: Date | null): void {
    this.update({ dueDateTo: date ? toIsoDate(date) : null });
  }

  protected clearFilters(): void {
    this.titleInput.set('');
    void this.router.navigate([], { relativeTo: this.route });
  }

  protected onSort(sort: Sort): void {
    this.update({ sort: sort.direction ? `${sort.active},${sort.direction}` : null });
  }

  protected onPage(event: PageEvent): void {
    this.update({ page: event.pageIndex || null, size: event.pageSize === PAGE_SIZES[0] ? null : event.pageSize }, true);
  }

  protected changeStatus({ task, status }: TaskStatusChange): void {
    this.taskService.updateStatus(task.id, status).subscribe({
      next: () => {
        this.notify.success(`Status alterado para “${STATUS_PLURAL_LABELS[status].toLowerCase()}”`);
        this.load(this.query());
      },
      error: (error: unknown) => {
        this.notify.error(error);
        this.load(this.query());
      },
    });
  }

  protected openTask(task: Task): void {
    void this.router.navigate(['/tarefas', task.id], { queryParams: { voltar: this.router.url } });
  }

  protected editTask(task: Task): void {
    void this.router.navigate(['/tarefas', task.id, 'editar'], { queryParams: { voltar: this.router.url } });
  }

  protected newTaskQuery(): Record<string, string | number> {
    const projectId = this.query().projectId;
    return projectId !== null ? { projeto: projectId, voltar: this.router.url } : { voltar: this.router.url };
  }

  protected removeTask(task: Task): void {
    this.confirm
      .ask({
        title: 'Excluir tarefa?',
        message: `A tarefa “${task.title}” será excluída. Não é possível desfazer.`,
        confirmLabel: 'Excluir tarefa',
        danger: true,
      })
      .pipe(
        filter(Boolean),
        switchMap(() => this.taskService.delete(task.id)),
      )
      .subscribe({
        next: () => {
          this.notify.success('Tarefa excluída');
          this.load(this.query());
        },
        error: (error: unknown) => this.notify.error(error),
      });
  }

  private load(query: TaskQuery): void {
    // The summary counts every status itself, so it gets the filters without status and overdue
    const filters: TaskFilter = {
      title: query.title || undefined,
      projectId: query.projectId ?? undefined,
      userId: query.userId ?? undefined,
      priority: query.priority ?? undefined,
      dueDateFrom: query.dueDateFrom ?? undefined,
      dueDateTo: query.dueDateTo ?? undefined,
    };
    this.loading.set(true);
    // A new filter cancels the request still running, so an old answer never replaces a newer one
    this.loading$?.unsubscribe();
    this.loading$ = forkJoin({
      page: this.taskService.list({
        ...filters,
        status: query.status ?? undefined,
        overdue: query.overdue || undefined,
        page: query.page,
        size: query.size,
        sort: query.sort ?? undefined,
      }),
      summary: this.taskService.summary(filters),
    }).subscribe({
      next: ({ page, summary }) => {
        this.loading.set(false);
        // A deletion can leave the last page empty: go to the new last page
        if (page.content.length === 0 && query.page > 0 && page.page.totalPages > 0) {
          this.update({ page: page.page.totalPages - 1 }, true);
          return;
        }
        this.result.set(page);
        this.summary.set(summary);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.notify.error(error);
      },
    });
  }
}
