import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatSortModule, Sort, SortDirection } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { STATUS_CSS, STATUS_LABELS, TASK_STATUSES, Task, TaskStatus } from '../../core/models';
import { Avatar, OverdueChip, PriorityIndicator } from '../badges';
import { HasPermissionDirective } from '../has-permission.directive';

export interface TaskStatusChange {
  task: Task;
  status: TaskStatus;
}

// Task table used by the Tasks page (server-side sorting) and by the List tab of a project.
// The status changes right in the row; a click on the row opens the task
@Component({
  selector: 'app-task-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    MatButtonModule,
    MatIconModule,
    MatSelectModule,
    MatSortModule,
    MatTableModule,
    MatTooltipModule,
    Avatar,
    OverdueChip,
    PriorityIndicator,
    HasPermissionDirective,
  ],
  templateUrl: './task-table.html',
  styleUrl: './task-table.css',
})
export class TaskTable {
  readonly tasks = input.required<Task[]>();
  readonly showProject = input(true);
  readonly sortable = input(false);
  readonly sortActive = input('');
  readonly sortDirection = input<SortDirection>('');
  readonly compact = input(false);

  readonly sortChange = output<Sort>();
  readonly statusChange = output<TaskStatusChange>();
  readonly edit = output<Task>();
  readonly remove = output<Task>();
  readonly open = output<Task>();

  protected readonly statuses = TASK_STATUSES;

  protected readonly columns = computed(() =>
    this.compact()
      ? ['title', 'status', 'dueDate', 'actions']
      : ['title', 'user', 'priority', 'status', 'dueDate', 'actions'],
  );

  protected statusLabel(status: TaskStatus): string {
    return STATUS_LABELS[status];
  }

  protected statusClass(status: TaskStatus): string {
    return `mf-chip st-${STATUS_CSS[status]}`;
  }

  protected changeStatus(task: Task, status: TaskStatus): void {
    if (status !== task.status) {
      this.statusChange.emit({ task, status });
    }
  }
}
