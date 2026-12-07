import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { distinctUntilChanged } from 'rxjs';
import { ProjectService, TaskService } from '../../core/api.services';
import { safeReturnUrl } from '../../core/auth/guards';
import { fromIsoDate, startOfToday, toIsoDate, todayIso } from '../../core/dates';
import {
  PRIORITY_LABELS,
  Project,
  STATUS_LABELS,
  TASK_PRIORITIES,
  TASK_STATUSES,
  Task,
  TaskPayload,
  TaskPriority,
  TaskStatus,
  User,
} from '../../core/models';
import { NotifyService } from '../../core/notify.service';
import { Avatar } from '../../shared/badges';
import { PendingChanges } from '../../shared/confirm';

// New task (/tarefas/nova?projeto=1) or edit (/tarefas/:id/editar). The responsible user must be on the project
// team; empty means the project owner, as the API decides
@Component({
  selector: 'app-task-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatButtonToggleModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    Avatar,
  ],
  templateUrl: './task-form.html',
  styleUrl: './task-form.css',
})
export class TaskFormPage implements PendingChanges {
  readonly id = input<string>();
  // Query parameters: project to preselect and the page to return to
  readonly projeto = input<string>();
  readonly voltar = input<string>();

  private readonly taskService = inject(TaskService);
  private readonly projectService = inject(ProjectService);
  private readonly router = inject(Router);
  private readonly notify = inject(NotifyService);

  protected readonly statuses = TASK_STATUSES;
  protected readonly priorities = TASK_PRIORITIES;
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly priorityLabels = PRIORITY_LABELS;

  protected readonly task = signal<Task | null>(null);
  protected readonly projects = signal<Project[]>([]);
  protected readonly members = signal<User[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly isEdit = computed(() => this.id() !== undefined);
  private readonly originalDueDate = signal<string | null>(null);
  private readonly projectId = signal<number | null>(null);
  private leaving = false;

  // The calendar starts today; an overdue task being edited may keep its old date
  protected readonly minDate = computed(() => {
    const original = fromIsoDate(this.originalDueDate());
    const today = startOfToday();
    return original && original < today ? original : today;
  });

  protected readonly selectedProject = computed(() => {
    const projectId = this.projectId();
    return this.projects().find((project) => project.id === projectId) ?? null;
  });

  // Same rule as the API: a new due date cannot be in the past, but an unchanged one can
  private readonly notInPast = (control: AbstractControl<Date | null>): ValidationErrors | null => {
    const value = control.value;
    if (!value) {
      return null;
    }
    const iso = toIsoDate(value);
    return iso !== this.originalDueDate() && iso < todayIso() ? { pastDate: true } : null;
  };

  protected readonly form = new FormGroup({
    title: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(3), Validators.maxLength(150)],
    }),
    description: new FormControl('', { nonNullable: true }),
    projectId: new FormControl<number | null>(null, Validators.required),
    // 0 = the project owner (mat-select shows no text for a null value)
    userId: new FormControl(0, { nonNullable: true }),
    priority: new FormControl<TaskPriority>('MEDIA', { nonNullable: true }),
    status: new FormControl<TaskStatus>('PENDENTE', { nonNullable: true }),
    dueDate: new FormControl<Date | null>(null, this.notInPast),
  });

  constructor() {
    this.projectService.list({ size: 200, sort: 'name' }).subscribe({
      next: (page) => this.projects.set(page.content),
      error: (error: unknown) => this.notify.error(error),
    });

    // Choosing a project loads its team for the responsible field
    this.form.controls.projectId.valueChanges
      .pipe(distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((projectId) => {
        this.projectId.set(projectId);
        this.loadMembers(projectId);
      });

    effect(() => {
      const id = this.id();
      const preselected = this.projeto();
      untracked(() => {
        if (id !== undefined) {
          this.load(Number(id));
        } else if (preselected && /^\d+$/.test(preselected)) {
          this.form.controls.projectId.setValue(Number(preselected));
          this.form.markAsPristine();
        }
      });
    });
  }

  hasPendingChanges(): boolean {
    return this.form.dirty && !this.leaving;
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    if (value.projectId === null) {
      return;
    }
    const payload: TaskPayload = {
      title: value.title.trim(),
      description: value.description.trim() || null,
      status: value.status,
      priority: value.priority,
      dueDate: value.dueDate ? toIsoDate(value.dueDate) : null,
      project: { id: value.projectId },
      user: value.userId ? { id: value.userId } : null,
    };

    const task = this.task();
    this.saving.set(true);
    const request = task ? this.taskService.update(task.id, payload) : this.taskService.create(payload);
    request.subscribe({
      next: (saved) => {
        this.leaving = true;
        this.notify.success(task ? 'Tarefa salva' : 'Tarefa criada');
        const back = this.voltar();
        void this.router.navigateByUrl(back ? safeReturnUrl(back) : `/tarefas/${saved.id}`);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.notify.error(error);
      },
    });
  }

  protected cancel(): void {
    const back = this.voltar();
    const task = this.task();
    void this.router.navigateByUrl(back ? safeReturnUrl(back) : task ? `/tarefas/${task.id}` : '/tarefas');
  }

  private load(id: number): void {
    this.loading.set(true);
    this.taskService.get(id).subscribe({
      next: (task) => {
        this.loading.set(false);
        this.task.set(task);
        this.originalDueDate.set(task.dueDate);
        this.form.reset({
          title: task.title,
          description: task.description ?? '',
          projectId: task.project.id,
          userId: task.user?.id ?? 0,
          priority: task.priority,
          status: task.status,
          dueDate: fromIsoDate(task.dueDate),
        });
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.notify.loadError(error);
      },
    });
  }

  private loadMembers(projectId: number | null): void {
    if (projectId === null) {
      this.members.set([]);
      return;
    }
    this.projectService.members(projectId).subscribe({
      next: (members) => {
        this.members.set(members);
        // The responsible user must be on the team of the chosen project
        const userId = this.form.controls.userId.value;
        if (userId !== 0 && !members.some((member) => member.id === userId)) {
          this.form.controls.userId.setValue(0);
        }
      },
      error: (error: unknown) => this.notify.error(error),
    });
  }
}
