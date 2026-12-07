import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { ArcElement, Chart, DoughnutController, Tooltip } from 'chart.js';
import { STATUS_CSS, STATUS_PLURAL_LABELS, TASK_STATUSES, TaskSummary } from '../../core/models';
import { ThemeService } from '../../core/theme.service';

Chart.register(DoughnutController, ArcElement, Tooltip);

// Chart.js draws on a canvas, which cannot read the light-dark() CSS colors, so each theme has its own palette.
// The values match the --mf-*-dot colors of styles.scss (pending, in progress, done)
const PALETTES = {
  light: ['#7a8194', '#d08a00', '#1f8a52'],
  dark: ['#aab1c4', '#f3c062', '#7cd69d'],
};

// Doughnut with the number of tasks per status, the total in the middle and the legend beside it
@Component({
  selector: 'app-status-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="chart-row">
      <div class="chart-box">
        <canvas #canvas role="img" [attr.aria-label]="description()"></canvas>
        <div class="center" aria-hidden="true">
          <strong>{{ summary().total }}</strong>
          <span>{{ summary().total === 1 ? 'tarefa' : 'tarefas' }}</span>
        </div>
      </div>
      <ul class="legend">
        @for (item of legend(); track item.status) {
          <li><i [class]="'dot dot-' + item.css"></i>{{ item.label }}<b>{{ item.count }}</b></li>
        }
      </ul>
    </div>
  `,
  styles: `
    .chart-row {
      display: flex;
      align-items: center;
      gap: 24px;
      flex-wrap: wrap;
    }
    .chart-box {
      position: relative;
      width: 150px;
      height: 150px;
      flex: none;
    }
    .center {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      pointer-events: none;
    }
    .center strong {
      font-family: var(--mf-display);
      font-size: 1.7rem;
      line-height: 1;
    }
    .center span {
      color: var(--mf-muted);
      font-size: 0.8rem;
    }
    .legend {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 10px;
      min-width: 170px;
    }
    .legend li {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .legend b {
      margin-left: auto;
      padding-left: 16px;
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class StatusChart {
  readonly summary = input.required<TaskSummary>();

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly theme = inject(ThemeService);
  private chart: Chart<'doughnut'> | null = null;

  protected readonly legend = computed(() =>
    TASK_STATUSES.map((status) => ({
      status,
      label: STATUS_PLURAL_LABELS[status],
      css: STATUS_CSS[status],
      count: this.summary().byStatus[status] ?? 0,
    })),
  );

  protected readonly description = computed(() =>
    this.legend()
      .map((item) => `${item.count} ${item.label.toLowerCase()}`)
      .join(', '),
  );

  constructor() {
    // Redraws when the numbers or the theme change
    afterRenderEffect(() => {
      const counts = this.legend().map((item) => item.count);
      const palette = this.theme.isDark() ? PALETTES.dark : PALETTES.light;
      this.chart?.destroy();
      this.chart = new Chart(this.canvas().nativeElement, {
        type: 'doughnut',
        data: {
          labels: this.legend().map((item) => item.label),
          datasets: [{ data: counts, backgroundColor: palette, borderWidth: 0, spacing: 2 }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '68%',
          plugins: { tooltip: { displayColors: false } },
        },
      });
    });
    inject(DestroyRef).onDestroy(() => this.chart?.destroy());
  }
}
