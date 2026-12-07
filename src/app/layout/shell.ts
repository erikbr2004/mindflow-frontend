import { BreakpointObserver } from '@angular/cdk/layout';
import { ChangeDetectionStrategy, Component, computed, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSidenav, MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { filter, map } from 'rxjs';
import { AuthService } from '../core/auth/auth.service';
import { ThemeService } from '../core/theme.service';
import { Avatar } from '../shared/badges';
import { ThemeToggle } from '../shared/theme-toggle';

const MOBILE_QUERY = '(max-width: 767.98px)';

interface NavLink {
  path: string;
  label: string;
  icon: string;
}

// Frame of the logged-in pages: side menu on large screens, a top bar with a drawer menu on phones
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    MatButtonModule,
    MatIconModule,
    MatSidenavModule,
    MatToolbarModule,
    Avatar,
    ThemeToggle,
  ],
  templateUrl: './shell.html',
  styleUrl: './shell.css',
})
export class Shell {
  protected readonly auth = inject(AuthService);
  protected readonly theme = inject(ThemeService);
  private readonly sidenav = viewChild.required(MatSidenav);

  protected readonly isMobile = toSignal(
    inject(BreakpointObserver)
      .observe(MOBILE_QUERY)
      .pipe(map((state) => state.matches)),
    { initialValue: window.matchMedia(MOBILE_QUERY).matches },
  );

  // Usuários only appears for administrators (ROLE_SAVE_USER)
  protected readonly links = computed<NavLink[]>(() => [
    { path: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
    { path: '/projetos', label: 'Projetos', icon: 'folder' },
    { path: '/tarefas', label: 'Tarefas', icon: 'task' },
    ...(this.auth.isAdmin() ? [{ path: '/usuarios', label: 'Usuários', icon: 'users' }] : []),
  ]);

  constructor() {
    // On phones the menu covers the page, so it closes after choosing a page
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        if (this.isMobile()) {
          void this.sidenav().close();
        }
      });
  }

  protected logout(): void {
    this.auth.logout();
  }
}
