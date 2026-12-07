import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { Subscription, forkJoin } from 'rxjs';
import { ProjectService, TaskService } from '../../core/api.services';
import { AuthService } from '../../core/auth/auth.service';
import { addDaysIso, fromIsoDate, todayIso } from '../../core/dates';
import { Project, STATUS_CSS, STATUS_PLURAL_LABELS, TASK_STATUSES, Task, TaskFilter, TaskSummary } from '../../core/models';
import { NotifyService } from '../../core/notify.service';
import { OverdueChip } from '../../shared/badges';
import { HasPermissionDirective } from '../../shared/has-permission.directive';
import { StatusChart } from './status-chart';

interface StatCard {
  key: string;
  label: string;
  css: string;
  value: number | null;
  query: Record<string, string | number | boolean>;
  alert: boolean;
}

@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatProgressBarModule,
    MatSelectModule,
    OverdueChip,
    HasPermissionDirective,
    StatusChart,
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class DashboardPage {
  private readonly projectService = inject(ProjectService);
  private readonly taskService = inject(TaskService);
  private readonly auth = inject(AuthService);
  private readonly notify = inject(NotifyService);

  protected readonly projects = signal<Project[]>([]);
  protected readonly projectCount = signal<number | null>(null);
  // 0 = all projects (mat-select shows no text for a null value)
  protected readonly selectedProject = signal(0);
  protected readonly summary = signal<TaskSummary | null>(null);
  protected readonly overdue = signal<Task[]>([]);
  protected readonly upcoming = signal<Task[]>([]);
  protected readonly loading = signal(true);

  protected readonly today = new Date();
  protected readonly todayIso = todayIso();
  protected readonly limitDate = fromIsoDate(addDaysIso(7));
  protected readonly firstName = computed(() => (this.auth.user()?.name ?? '').split(' ')[0]);
  private loading$: Subscription | null = null;

  // Each card opens the task list already filtered, also by the chosen project
  protected readonly statusCards = computed<StatCard[]>(() => {
    const summary = this.summary();
    const cards: StatCard[] = TASK_STATUSES.map((status) => ({
      key: status,
      label: STATUS_PLURAL_LABELS[status],
      css: STATUS_CSS[status],
      value: summary ? summary.byStatus[status] : null,
      query: this.taskQuery({ status }),
      alert: false,
    }));
    cards.push({
      key: 'overdue',
      label: 'Atrasadas',
      css: 'atr',
      value: summary ? summary.overdue : null,
      query: this.taskQuery({ overdue: true }),
      alert: true,
    });
    return cards;
  });

  constructor() {
    this.projectService.list({ size: 100, sort: 'name' }).subscribe({
      next: (page) => {
        this.projects.set(page.content);
        this.projectCount.set(page.page.totalElements);
      },
      error: (error: unknown) => this.notify.error(error),
    });

    effect(() => {
      const projectId = this.selectedProject();
      untracked(() => this.load(projectId));
    });
  }

  protected taskQuery(extra: Record<string, string | boolean>): Record<string, string | number | boolean> {
    const projectId = this.selectedProject();
    return projectId ? { ...extra, projectId } : extra;
  }

  private load(projectId: number): void {
    this.loading.set(true);
    const filter: TaskFilter = projectId ? { projectId } : {};

    // Choosing another project cancels the request still running, so an old answer never replaces a newer one
    this.loading$?.unsubscribe();
    this.loading$ = forkJoin({
      summary: this.taskService.summary(filter),
      overdue: this.taskService.list({ ...filter, overdue: true, sort: 'dueDate,asc', size: 5 }),
      upcoming: this.taskService.list({
        ...filter,
        dueDateFrom: todayIso(),
        dueDateTo: addDaysIso(7),
        sort: 'dueDate,asc',
        size: 50,
      }),
    }).subscribe({
      next: ({ summary, overdue, upcoming }) => {
        this.summary.set(summary);
        this.overdue.set(overdue.content);
        // Finished tasks do not need attention, even with a close due date
        this.upcoming.set(upcoming.content.filter((task) => task.status !== 'CONCLUIDA').slice(0, 5));
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.notify.error(error);
      },
    });
  }
}
