import { BreakpointObserver } from '@angular/cdk/layout';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { filter, forkJoin, map, switchMap } from 'rxjs';
import { ProjectService, TaskService } from '../../core/api.services';
import { AuthService } from '../../core/auth/auth.service';
import { todayIso } from '../../core/dates';
import { Project, Task, User } from '../../core/models';
import { NotifyService } from '../../core/notify.service';
import { Avatar } from '../../shared/badges';
import { ConfirmService } from '../../shared/confirm';
import { EmptyState } from '../../shared/empty-state';
import { HasPermissionDirective } from '../../shared/has-permission.directive';
import { TaskStatusChange, TaskTable } from '../../shared/task-table/task-table';
import { ProjectBoard } from './project-board';
import { ProjectTeam } from './project-team';

// Project page: board, list and team. Every team member sees it and works on the tasks;
// only the owner edits, deletes and changes the team
@Component({
  selector: 'app-project-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    MatTabsModule,
    Avatar,
    EmptyState,
    HasPermissionDirective,
    ProjectBoard,
    ProjectTeam,
    TaskTable,
  ],
  templateUrl: './project-detail.html',
  styleUrl: './project-detail.css',
})
export class ProjectDetailPage {
  readonly id = input.required<string>();

  private readonly projectService = inject(ProjectService);
  private readonly taskService = inject(TaskService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(NotifyService);
  private readonly title = inject(Title);

  protected readonly project = signal<Project | null>(null);
  protected readonly tasks = signal<Task[]>([]);
  protected readonly loading = signal(true);
  protected readonly isOwner = computed(() => {
    const project = this.project();
    return project !== null && project.user.id === this.auth.user()?.id;
  });
  protected readonly canEditTasks = computed(() => this.auth.hasPermission('ROLE_SAVE_TASK'));
  protected readonly isMobile = toSignal(
    inject(BreakpointObserver)
      .observe('(max-width: 767.98px)')
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );
  protected readonly returnQuery = computed(() => ({ voltar: `/projetos/${this.id()}` }));

  constructor() {
    effect(() => {
      const id = Number(this.id());
      untracked(() => this.load(id));
    });
  }

  protected newTaskQuery(): Record<string, string> {
    return { projeto: this.id(), voltar: `/projetos/${this.id()}` };
  }

  // Moves the card right away and undoes it if the API refuses
  protected changeStatus({ task, status }: TaskStatusChange): void {
    const previous = this.tasks();
    this.tasks.update((tasks) =>
      tasks.map((item) =>
        item.id === task.id
          ? { ...item, status, overdue: !!item.dueDate && status !== 'CONCLUIDA' && item.dueDate < todayIso() }
          : item,
      ),
    );
    this.taskService.updateStatus(task.id, status).subscribe({
      next: (updated) => this.tasks.update((tasks) => tasks.map((item) => (item.id === updated.id ? updated : item))),
      error: (error: unknown) => {
        this.tasks.set(previous);
        this.notify.error(error);
      },
    });
  }

  protected openTask(task: Task): void {
    void this.router.navigate(['/tarefas', task.id], { queryParams: this.returnQuery() });
  }

  protected editTask(task: Task): void {
    void this.router.navigate(['/tarefas', task.id, 'editar'], { queryParams: this.returnQuery() });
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
          this.tasks.update((tasks) => tasks.filter((item) => item.id !== task.id));
          this.notify.success('Tarefa excluída');
        },
        error: (error: unknown) => this.notify.error(error),
      });
  }

  protected deleteProject(): void {
    const project = this.project();
    if (!project) {
      return;
    }
    const count = this.tasks().length;
    const tasksText =
      count === 0 ? 'Ele não tem tarefas.' : count === 1 ? 'A tarefa dele também será excluída.' : `As ${count} tarefas dele também serão excluídas.`;
    this.confirm
      .ask({
        title: 'Excluir projeto?',
        message: `O projeto “${project.name}” será excluído. ${tasksText} Não é possível desfazer.`,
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
          void this.router.navigate(['/projetos']);
        },
        error: (error: unknown) => this.notify.error(error),
      });
  }

  // Removing someone leaves their tasks without a responsible user, so the tasks are loaded again
  protected onMembersChange(members: User[]): void {
    this.project.update((project) => (project ? { ...project, members } : project));
    this.loadTasks(Number(this.id()));
  }

  private load(id: number): void {
    this.loading.set(true);
    forkJoin({
      project: this.projectService.get(id),
      tasks: this.taskService.list({ projectId: id, size: 500 }),
    }).subscribe({
      next: ({ project, tasks }) => {
        this.project.set(project);
        this.tasks.set(tasks.content);
        this.loading.set(false);
        this.title.setTitle(`${project.name} · MindFlow`);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.notify.loadError(error);
      },
    });
  }

  private loadTasks(id: number): void {
    this.taskService.list({ projectId: id, size: 500 }).subscribe({
      next: (page) => this.tasks.set(page.content),
      error: (error: unknown) => this.notify.error(error),
    });
  }
}
