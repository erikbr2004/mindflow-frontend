import { CdkDrag, CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { STATUS_CSS, STATUS_LABELS, TASK_STATUSES, Task, TaskPriority, TaskStatus } from '../../core/models';
import { Avatar, OverdueChip, PriorityIndicator } from '../../shared/badges';
import { TaskStatusChange } from '../../shared/task-table/task-table';

const PRIORITY_ORDER: Record<TaskPriority, number> = { ALTA: 0, MEDIA: 1, BAIXA: 2 };

// Higher priority first, then the closest due date; tasks without a due date go last
function boardOrder(a: Task, b: Task): number {
  const byPriority = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
  if (byPriority !== 0) {
    return byPriority;
  }
  return (a.dueDate ?? '9999-12-31').localeCompare(b.dueDate ?? '9999-12-31');
}

// Board with one column per status. Dragging a card to another column changes the task status
@Component({
  selector: 'app-project-board',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CdkDropListGroup, CdkDropList, CdkDrag, DatePipe, MatIconModule, Avatar, OverdueChip, PriorityIndicator],
  template: `
    <p class="hint muted small">
      <mat-icon svgIcon="drag" />
      {{ canEdit() ? 'Arraste um cartão para outra coluna para mudar o status.' : 'Clique num cartão para ver a tarefa.' }}
    </p>
    <div class="board" cdkDropListGroup>
      @for (column of columns(); track column.status) {
        <section
          class="column"
          cdkDropList
          [cdkDropListData]="column.status"
          [cdkDropListSortingDisabled]="true"
          [cdkDropListDisabled]="!canEdit()"
          (cdkDropListDropped)="drop($event)"
        >
          <header class="column-head">
            <i [class]="'dot dot-' + column.css"></i>
            {{ column.label }}
            <span class="count">{{ column.tasks.length }}</span>
          </header>
          @for (task of column.tasks; track task.id) {
            <article
              class="task"
              cdkDrag
              [cdkDragData]="task"
              [cdkDragStartDelay]="{ touch: 250, mouse: 0 }"
              (cdkDragEnded)="lastDragEnd = now()"
              (click)="openTask(task)"
              (keydown.enter)="open.emit(task)"
              tabindex="0"
            >
              <strong class="title">{{ task.title }}</strong>
              <div class="meta">
                <app-priority [priority]="task.priority" />
                @if (task.overdue) {
                  <app-overdue-chip [label]="(task.dueDate | date: 'dd/MM') + ' · atrasada'" />
                } @else if (task.dueDate) {
                  <span class="muted small">{{ task.dueDate | date: 'dd/MM' }}</span>
                } @else {
                  <span class="muted small">Sem prazo</span>
                }
              </div>
              @if (task.user; as user) {
                <span class="who"><app-avatar [name]="user.name" [size]="24" />{{ user.name }}</span>
              } @else {
                <span class="muted small">Sem responsável</span>
              }
            </article>
          } @empty {
            <p class="column-empty muted small">Nenhuma tarefa</p>
          }
        </section>
      }
    </div>
  `,
  styles: `
    .hint {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 0 0 10px;
    }
    .hint .mat-icon {
      width: 16px;
      height: 16px;
    }
    .board {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
      align-items: start;
    }
    .column {
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-height: 160px;
      padding: 10px;
      border-radius: var(--mf-radius);
      background: var(--mat-sys-surface-container);
    }
    .column.cdk-drop-list-receiving {
      box-shadow: inset 0 0 0 2px var(--mat-sys-primary);
    }
    .column-head {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 2px 4px 4px;
      font-weight: 600;
    }
    .count {
      margin-left: auto;
      color: var(--mf-muted);
      font-variant-numeric: tabular-nums;
    }
    .task {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 12px;
      border: 1px solid var(--mf-border);
      border-radius: 10px;
      background: var(--mat-sys-surface);
      cursor: pointer;
    }
    .task:hover,
    .task:focus-visible {
      border-color: var(--mat-sys-primary);
      outline: none;
    }
    .task.cdk-drag-preview {
      box-shadow: 0 10px 28px rgb(0 0 0 / 0.2);
      transform: rotate(-1.5deg);
    }
    .task.cdk-drag-placeholder {
      opacity: 0.35;
    }
    .title {
      overflow-wrap: anywhere;
    }
    .meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .who {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 0.85rem;
    }
    .column-empty {
      margin: 8px 4px;
    }
    @media (max-width: 767.98px) {
      .board {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class ProjectBoard {
  readonly tasks = input.required<Task[]>();
  readonly canEdit = input(true);
  readonly statusChange = output<TaskStatusChange>();
  readonly open = output<Task>();

  protected lastDragEnd = 0;

  protected readonly columns = computed(() =>
    TASK_STATUSES.map((status) => ({
      status,
      label: STATUS_LABELS[status],
      css: STATUS_CSS[status],
      tasks: this.tasks()
        .filter((task) => task.status === status)
        .sort(boardOrder),
    })),
  );

  protected now(): number {
    return Date.now();
  }

  // The drop of a drag would also count as a click on the card
  protected openTask(task: Task): void {
    if (Date.now() - this.lastDragEnd > 250) {
      this.open.emit(task);
    }
  }

  protected drop(event: CdkDragDrop<TaskStatus, TaskStatus, Task>): void {
    if (event.previousContainer !== event.container) {
      this.statusChange.emit({ task: event.item.data, status: event.container.data });
    }
  }
}
