import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { catchError, debounceTime, distinctUntilChanged, filter, map, of, switchMap } from 'rxjs';
import { ProjectService, UserService } from '../../core/api.services';
import { Project, User } from '../../core/models';
import { NotifyService } from '../../core/notify.service';
import { Avatar } from '../../shared/badges';
import { ConfirmService } from '../../shared/confirm';

// Team of a project. Everybody sees it; only the owner adds and removes people
@Component({
  selector: 'app-project-team',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    MatAutocompleteModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    Avatar,
  ],
  template: `
    @if (isOwner()) {
      <mat-form-field class="search" subscriptSizing="dynamic">
        <mat-label>Adicionar pessoa à equipe</mat-label>
        <mat-icon matPrefix svgIcon="person-add" />
        <input
          matInput
          [formControl]="search"
          [matAutocomplete]="auto"
          placeholder="Digite o nome ou o email"
        />
        <mat-autocomplete #auto="matAutocomplete" [displayWith]="displayUser" (optionSelected)="add($event.option.value)">
          @for (user of options(); track user.id) {
            <mat-option [value]="user">
              <span class="option"><app-avatar [name]="user.name" [size]="26" />{{ user.name }}<span class="muted small">{{ user.email }}</span></span>
            </mat-option>
          }
        </mat-autocomplete>
      </mat-form-field>
    }

    <ul class="members">
      @for (member of project().members; track member.id) {
        <li class="member">
          <app-avatar [name]="member.name" [size]="34" />
          <span class="who">
            <strong>{{ member.name }}</strong>
            <span class="muted small">{{ member.email }}</span>
          </span>
          @if (member.id === project().user.id) {
            <span class="mf-chip chip-brand">Dono</span>
          } @else if (isOwner()) {
            <button matButton type="button" class="danger-button" [disabled]="busy()" (click)="remove(member)">
              <mat-icon svgIcon="person-remove" />
              Tirar da equipe
            </button>
          }
        </li>
      }
    </ul>
  `,
  styles: `
    .search {
      width: min(100%, 460px);
      margin-bottom: 12px;
    }
    .option {
      display: inline-flex;
      align-items: center;
      gap: 10px;
    }
    .members {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .member {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px 0;
      border-top: 1px solid var(--mf-border);
    }
    .member:first-child {
      border-top: 0;
    }
    .who {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-width: 0;
    }
  `,
})
export class ProjectTeam {
  readonly project = input.required<Project>();
  readonly isOwner = input.required<boolean>();
  readonly membersChange = output<User[]>();

  private readonly projectService = inject(ProjectService);
  private readonly users = inject(UserService);
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(NotifyService);

  protected readonly search = new FormControl<string | User>('', { nonNullable: true });
  protected readonly options = signal<User[]>([]);
  protected readonly busy = signal(false);

  constructor() {
    // Searches by email when the text has an @, otherwise by name; people already on the team are left out
    this.search.valueChanges
      .pipe(
        debounceTime(250),
        map((value) => (typeof value === 'string' ? value.trim() : '')),
        distinctUntilChanged(),
        switchMap((term) => {
          if (term.length < 2) {
            return of<User[]>([]);
          }
          const filter = term.includes('@') ? { email: term, size: 8 } : { name: term, size: 8 };
          return this.users.list(filter).pipe(
            map((page) => page.content),
            catchError(() => of<User[]>([])),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((users) => {
        const memberIds = new Set(this.project().members.map((member) => member.id));
        this.options.set(users.filter((user) => !memberIds.has(user.id)));
      });
  }

  protected readonly displayUser = (value: User | string | null): string =>
    typeof value === 'string' ? value : (value?.name ?? '');

  protected add(user: User): void {
    this.busy.set(true);
    this.projectService.addMember(this.project().id, user.id).subscribe({
      next: (members) => {
        this.busy.set(false);
        this.search.setValue('');
        this.options.set([]);
        this.membersChange.emit(members);
        this.notify.success(`${user.name} entrou na equipe`);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.notify.error(error);
      },
    });
  }

  protected remove(member: User): void {
    const project = this.project();
    this.confirm
      .ask({
        title: 'Tirar da equipe?',
        message:
          `${member.name} deixa de ver o projeto “${project.name}”.\n` +
          `As tarefas de ${member.name} neste projeto ficam sem responsável.`,
        confirmLabel: 'Tirar da equipe',
        danger: true,
      })
      .pipe(
        filter(Boolean),
        switchMap(() => {
          this.busy.set(true);
          return this.projectService.removeMember(project.id, member.id);
        }),
      )
      .subscribe({
        next: (members) => {
          this.busy.set(false);
          this.membersChange.emit(members);
          this.notify.success(`${member.name} saiu da equipe`);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.notify.error(error);
        },
      });
  }
}
