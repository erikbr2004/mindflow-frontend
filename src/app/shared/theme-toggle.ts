import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ThemeService } from '../core/theme.service';

// Switches between light and dark mode. The icon shows the mode the click goes to
@Component({
  selector: 'app-theme-toggle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, MatTooltipModule],
  template: `
    <button
      matIconButton
      type="button"
      (click)="theme.toggle()"
      [matTooltip]="theme.isDark() ? 'Mudar para o modo claro' : 'Mudar para o modo escuro'"
      [attr.aria-label]="theme.isDark() ? 'Mudar para o modo claro' : 'Mudar para o modo escuro'"
    >
      <mat-icon [svgIcon]="theme.isDark() ? 'sun' : 'moon'" />
    </button>
  `,
})
export class ThemeToggle {
  protected readonly theme = inject(ThemeService);
}
