import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { ProjectService } from '../../core/api.services';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage, httpStatus } from '../../core/http';
import { Project, ProjectPayload } from '../../core/models';
import { NotifyService } from '../../core/notify.service';
import { PendingChanges } from '../../shared/confirm';

// New project (/projetos/novo) or edit (/projetos/:id/editar). Only the owner edits; the owner may also
// transfer the project to someone on the team
@Component({
  selector: 'app-project-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
  ],
  template: `
    @if (loading()) {
      <mat-progress-bar mode="indeterminate" class="loading-bar" />
    }
    <div class="page narrow">
      <nav class="crumb">
        <a routerLink="/projetos">Projetos</a>
        @if (project(); as project) {
          / <a [routerLink]="['/projetos', project.id]">{{ project.name }}</a>
        }
        / {{ isEdit() ? 'Editar' : 'Novo projeto' }}
      </nav>
      <header class="page-header">
        <h1>{{ isEdit() ? 'Editar projeto' : 'Novo projeto' }}</h1>
      </header>

      <form class="panel form" [formGroup]="form" (ngSubmit)="save()" novalidate>
        <mat-form-field>
          <mat-label>Nome</mat-label>
          <input matInput formControlName="name" maxlength="150" />
          @if (form.controls.name.hasError('required')) {
            <mat-error>Informe o nome do projeto</mat-error>
          } @else if (form.controls.name.hasError('minlength')) {
            <mat-error>Use pelo menos 3 caracteres</mat-error>
          } @else if (form.controls.name.hasError('inUse')) {
            <mat-error>{{ form.controls.name.getError('inUse') }}</mat-error>
          }
        </mat-form-field>

        <mat-form-field>
          <mat-label>Descrição</mat-label>
          <textarea matInput formControlName="description" rows="4"></textarea>
        </mat-form-field>

        @if (project(); as project) {
          <mat-form-field>
            <mat-label>Dono do projeto</mat-label>
            <mat-select formControlName="ownerId">
              @for (member of project.members; track member.id) {
                <mat-option [value]="member.id">{{ member.name }}</mat-option>
              }
            </mat-select>
            <mat-hint>Ao transferir, você continua na equipe, mas só o novo dono poderá editar o projeto.</mat-hint>
          </mat-form-field>
        }

        <div class="form-actions">
          <button matButton type="button" (click)="cancel()">Cancelar</button>
          <button matButton="filled" type="submit" [disabled]="saving()">
            {{ isEdit() ? 'Salvar projeto' : 'Criar projeto' }}
          </button>
        </div>
      </form>
    </div>
  `,
  styles: `
    .narrow {
      max-width: 760px;
    }
    .form {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
  `,
})
export class ProjectFormPage implements PendingChanges {
  readonly id = input<string>();

  private readonly projectService = inject(ProjectService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notify = inject(NotifyService);

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(150)]],
    description: [''],
    ownerId: [0],
  });
  protected readonly project = signal<Project | null>(null);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly isEdit = computed(() => this.id() !== undefined);
  private leaving = false;

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => {
        if (id !== undefined) {
          this.load(Number(id));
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
    const { name, description, ownerId } = this.form.getRawValue();
    const project = this.project();
    const payload: ProjectPayload = { name: name.trim(), description: description.trim() || null };
    if (project && ownerId !== project.user.id) {
      payload.user = { id: ownerId };
    }

    this.saving.set(true);
    const request = project ? this.projectService.update(project.id, payload) : this.projectService.create(payload);
    request.subscribe({
      next: (saved) => {
        this.leaving = true;
        this.notify.success(project ? 'Projeto salvo' : 'Projeto criado');
        void this.router.navigate(['/projetos', saved.id]);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        if (httpStatus(error) === 409) {
          this.form.controls.name.setErrors({ inUse: apiErrorMessage(error) });
          this.form.controls.name.markAsTouched();
        } else {
          this.notify.error(error);
        }
      },
    });
  }

  protected cancel(): void {
    const project = this.project();
    void this.router.navigate(project ? ['/projetos', project.id] : ['/projetos']);
  }

  private load(id: number): void {
    this.loading.set(true);
    this.projectService.get(id).subscribe({
      next: (project) => {
        this.loading.set(false);
        if (project.user.id !== this.auth.user()?.id) {
          void this.router.navigate(['/acesso-negado'], { skipLocationChange: true });
          return;
        }
        this.project.set(project);
        this.form.reset({ name: project.name, description: project.description ?? '', ownerId: project.user.id });
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.notify.loadError(error);
      },
    });
  }
}
