import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { filter, switchMap } from 'rxjs';
import { TaskService } from '../../core/api.services';
import { AuthService } from '../../core/auth/auth.service';
import { safeReturnUrl } from '../../core/auth/guards';
import { STATUS_LABELS, TASK_STATUSES, Task, TaskStatus } from '../../core/models';
import { NotifyService } from '../../core/notify.service';
import { Avatar, OverdueChip, PriorityIndicator } from '../../shared/badges';
import { ConfirmService } from '../../shared/confirm';
import { HasPermissionDirective } from '../../shared/has-permission.directive';

@Component({
  selector: 'app-task-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatProgressBarModule,
    MatSelectModule,
    Avatar,
    OverdueChip,
    PriorityIndicator,
    HasPermissionDirective,
  ],
  template: `
    @if (loading()) {
      <mat-progress-bar mode="indeterminate" class="loading-bar" />
    }
    @if (task(); as task) {
      <div class="page narrow">
        <nav class="crumb">
          <a [routerLink]="backUrl()">{{ backLabel() }}</a> / {{ task.title }}
        </nav>

        <header class="page-header">
          <div class="heading">
            <h1>{{ task.title }}</h1>
            @if (task.overdue) {
              <app-overdue-chip [label]="'Atrasada desde ' + (task.dueDate | date: 'dd/MM/yyyy')" />
            }
          </div>
          <div class="header-actions">
            <a
              *appHasPermission="'ROLE_SAVE_TASK'"
              matButton="outlined"
              [routerLink]="['/tarefas', task.id, 'editar']"
              [queryParams]="{ voltar: currentUrl() }"
            >
              <mat-icon svgIcon="edit" />
              Editar
            </a>
            <button
              *appHasPermission="'ROLE_REMOVE_TASK'"
              matButton="outlined"
              class="danger-button"
              type="button"
              (click)="remove(task)"
            >
              <mat-icon svgIcon="delete" />
              Excluir
            </button>
          </div>
        </header>

        <section class="panel details">
          <div class="field">
            <span class="field-label">Status</span>
            <mat-form-field class="status" subscriptSizing="dynamic">
              <mat-select
                [value]="task.status"
                [disabled]="!canEdit()"
                aria-label="Status"
                (selectionChange)="changeStatus(task, $event.value)"
              >
                @for (status of statuses; track status) {
                  <mat-option [value]="status">{{ statusLabels[status] }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          </div>
          <div class="field">
            <span class="field-label">Prioridade</span>
            <app-priority [priority]="task.priority" />
          </div>
          <div class="field">
            <span class="field-label">Projeto</span>
            <a [routerLink]="['/projetos', task.project.id]">{{ task.project.name }}</a>
          </div>
          <div class="field">
            <span class="field-label">Responsável</span>
            @if (task.user; as user) {
              <span class="who"><app-avatar [name]="user.name" [size]="26" />{{ user.name }}</span>
            } @else {
              <span class="muted">Sem responsável</span>
            }
          </div>
          <div class="field">
            <span class="field-label">Prazo</span>
            <span>{{ task.dueDate ? (task.dueDate | date: 'dd/MM/yyyy') : 'Sem prazo' }}</span>
          </div>
          <div class="field">
            <span class="field-label">Criada em</span>
            <span>{{ task.createdAt | date: "dd/MM/yyyy 'às' HH:mm" }}</span>
          </div>
          <div class="field wide">
            <span class="field-label">Descrição</span>
            @if (task.description) {
              <p class="description">{{ task.description }}</p>
            } @else {
              <p class="muted description">Sem descrição.</p>
            }
          </div>
        </section>
      </div>
    }
  `,
  styles: `
    .narrow {
      max-width: 900px;
    }
    .heading {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 8px;
      min-width: 0;
      flex: 1 1 320px;
    }
    .heading h1 {
      overflow-wrap: anywhere;
    }
    .details {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
      gap: 20px 24px;
      padding: 20px;
    }
    .field {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      min-width: 0;
    }
    .wide {
      grid-column: 1 / -1;
    }
    .status {
      width: 200px;
    }
    .who {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    .description {
      margin: 0;
      white-space: pre-line;
      overflow-wrap: anywhere;
    }
  `,
})
export class TaskDetailPage {
  readonly id = input.required<string>();
  readonly voltar = input<string>();

  private readonly taskService = inject(TaskService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(NotifyService);
  private readonly title = inject(Title);

  protected readonly statuses = TASK_STATUSES;
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly task = signal<Task | null>(null);
  protected readonly loading = signal(true);
  protected readonly canEdit = computed(() => this.auth.hasPermission('ROLE_SAVE_TASK'));

  protected readonly backUrl = computed(() => {
    const back = this.voltar();
    return back ? safeReturnUrl(back) : '/tarefas';
  });
  protected readonly backLabel = computed(() => (this.backUrl().startsWith('/projetos') ? 'Projeto' : 'Tarefas'));

  constructor() {
    effect(() => {
      const id = Number(this.id());
      untracked(() => this.load(id));
    });
  }

  protected currentUrl(): string {
    return this.router.url;
  }

  protected changeStatus(task: Task, status: TaskStatus): void {
    this.taskService.updateStatus(task.id, status).subscribe({
      next: (updated) => {
        this.task.set(updated);
        this.notify.success('Status alterado');
      },
      error: (error: unknown) => {
        this.task.set({ ...task });
        this.notify.error(error);
      },
    });
  }

  protected remove(task: Task): void {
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
          void this.router.navigateByUrl(this.backUrl());
        },
        error: (error: unknown) => this.notify.error(error),
      });
  }

  private load(id: number): void {
    this.loading.set(true);
    this.taskService.get(id).subscribe({
      next: (task) => {
        this.task.set(task);
        this.loading.set(false);
        this.title.setTitle(`${task.title} · MindFlow`);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.notify.loadError(error);
      },
    });
  }
}
