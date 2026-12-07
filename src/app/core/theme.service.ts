import { Injectable, computed, signal } from '@angular/core';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'mindflow.theme';

// Light and dark mode. The choice is saved in the browser; without a choice, the app follows the operating system.
// The theme is applied by the data-theme attribute of <html>, which sets the color-scheme used by the Material
// theme and by the light-dark() colors in styles.scss
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly current = signal<Theme>(initialTheme());

  readonly theme = this.current.asReadonly();
  readonly isDark = computed(() => this.current() === 'dark');

  constructor() {
    apply(this.current());
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    query.addEventListener('change', (event) => {
      if (!savedTheme()) {
        this.set(event.matches ? 'dark' : 'light', false);
      }
    });
  }

  toggle(): void {
    this.set(this.isDark() ? 'light' : 'dark', true);
  }

  private set(theme: Theme, save: boolean): void {
    this.current.set(theme);
    apply(theme);
    if (save) {
      try {
        localStorage.setItem(STORAGE_KEY, theme);
      } catch {
        // Storage blocked: the theme changes only for this visit
      }
    }
  }
}

function savedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function initialTheme(): Theme {
  return savedTheme() ?? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
}

function apply(theme: Theme): void {
  document.documentElement.setAttribute('data-theme', theme);
}
