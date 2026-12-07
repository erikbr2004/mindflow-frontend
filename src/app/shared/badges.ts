import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { PRIORITY_LABELS, STATUS_CSS, STATUS_LABELS, TaskPriority, TaskStatus } from '../core/models';

// Small visual pieces shared by the task screens

@Component({
  selector: 'app-status-chip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="mf-chip" [class]="'st-' + css()">{{ label() }}</span>`,
})
export class StatusChip {
  readonly status = input.required<TaskStatus>();
  protected readonly label = computed(() => STATUS_LABELS[this.status()]);
  protected readonly css = computed(() => STATUS_CSS[this.status()]);
}

@Component({
  selector: 'app-overdue-chip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `<span class="mf-chip st-atr"><mat-icon svgIcon="clock" />{{ label() }}</span>`,
})
export class OverdueChip {
  readonly label = input('Atrasada');
}

// Three bars, filled up to the priority level
@Component({
  selector: 'app-priority',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="priority" [class]="'priority p-' + priority()">
      <span class="bars" aria-hidden="true"><i></i><i></i><i></i></span>
      {{ label() }}
    </span>
  `,
  styles: `
    .priority {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 0.85rem;
      white-space: nowrap;
    }
    .bars {
      display: inline-flex;
      align-items: flex-end;
      gap: 2px;
    }
    .bars i {
      width: 3px;
      border-radius: 1px;
      background: var(--mat-sys-outline-variant);
    }
    .bars i:nth-child(1) { height: 6px; }
    .bars i:nth-child(2) { height: 9px; }
    .bars i:nth-child(3) { height: 12px; }
    .p-BAIXA { color: var(--mf-muted); }
    .p-MEDIA { color: var(--mf-and-fg); }
    .p-ALTA { color: var(--mf-atr-fg); }
    .p-BAIXA .bars i:nth-child(-n + 1),
    .p-MEDIA .bars i:nth-child(-n + 2),
    .p-ALTA .bars i:nth-child(-n + 3) {
      background: currentColor;
    }
  `,
})
export class PriorityIndicator {
  readonly priority = input.required<TaskPriority>();
  protected readonly label = computed(() => PRIORITY_LABELS[this.priority()]);
}

// Initials in a colored circle; the color comes from the name, so a person always gets the same one
@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span [class]="'avatar avatar-' + hue()" [style.--size]="size() + 'px'" [attr.title]="name()">{{ initials() }}</span>`,
  styles: `:host { display: inline-flex; }`,
})
export class Avatar {
  readonly name = input.required<string>();
  readonly size = input(28);

  protected readonly initials = computed(() => {
    const parts = this.name().trim().split(/\s+/).filter(Boolean);
    const first = parts[0]?.[0] ?? '?';
    const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
    return (first + last).toUpperCase();
  });

  protected readonly hue = computed(() => {
    let hash = 0;
    for (const char of this.name()) {
      hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
    }
    return hash % 6;
  });
}
