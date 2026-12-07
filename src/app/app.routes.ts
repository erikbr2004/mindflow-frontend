import { Routes } from '@angular/router';
import { authGuard, guestGuard, permissionGuard } from './core/auth/guards';
import { Shell } from './layout/shell';
import { pendingChangesGuard } from './shared/confirm';

// Each page is loaded only when it is opened (lazy loading).
// Route parameters and query parameters arrive as component inputs (withComponentInputBinding)
export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    title: 'Entrar · MindFlow',
    loadComponent: () => import('./features/auth/login').then((m) => m.LoginPage),
  },
  {
    path: 'cadastro',
    canActivate: [guestGuard],
    title: 'Criar conta · MindFlow',
    loadComponent: () => import('./features/auth/signup').then((m) => m.SignupPage),
  },
  {
    path: '',
    component: Shell,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        title: 'Dashboard · MindFlow',
        loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.DashboardPage),
      },
      {
        path: 'projetos',
        title: 'Projetos · MindFlow',
        loadComponent: () => import('./features/projects/project-list').then((m) => m.ProjectListPage),
      },
      {
        path: 'projetos/novo',
        title: 'Novo projeto · MindFlow',
        canDeactivate: [pendingChangesGuard],
        loadComponent: () => import('./features/projects/project-form').then((m) => m.ProjectFormPage),
      },
      {
        path: 'projetos/:id',
        title: 'Projeto · MindFlow',
        loadComponent: () => import('./features/projects/project-detail').then((m) => m.ProjectDetailPage),
      },
      {
        path: 'projetos/:id/editar',
        title: 'Editar projeto · MindFlow',
        canDeactivate: [pendingChangesGuard],
        loadComponent: () => import('./features/projects/project-form').then((m) => m.ProjectFormPage),
      },
      {
        path: 'tarefas',
        title: 'Tarefas · MindFlow',
        loadComponent: () => import('./features/tasks/task-list').then((m) => m.TaskListPage),
      },
      {
        path: 'tarefas/nova',
        title: 'Nova tarefa · MindFlow',
        canDeactivate: [pendingChangesGuard],
        loadComponent: () => import('./features/tasks/task-form').then((m) => m.TaskFormPage),
      },
      {
        path: 'tarefas/:id',
        title: 'Tarefa · MindFlow',
        loadComponent: () => import('./features/tasks/task-detail').then((m) => m.TaskDetailPage),
      },
      {
        path: 'tarefas/:id/editar',
        title: 'Editar tarefa · MindFlow',
        canDeactivate: [pendingChangesGuard],
        loadComponent: () => import('./features/tasks/task-form').then((m) => m.TaskFormPage),
      },
      {
        path: 'perfil',
        title: 'Meu perfil · MindFlow',
        canDeactivate: [pendingChangesGuard],
        loadComponent: () => import('./features/users/profile').then((m) => m.ProfilePage),
      },
      {
        path: 'usuarios',
        title: 'Usuários · MindFlow',
        canActivate: [permissionGuard],
        data: { permission: 'ROLE_SAVE_USER' },
        loadComponent: () => import('./features/users/users-admin').then((m) => m.UsersAdminPage),
      },
      {
        path: 'acesso-negado',
        title: 'Acesso negado · MindFlow',
        loadComponent: () => import('./features/errors/error-pages').then((m) => m.AccessDeniedPage),
      },
      {
        path: 'nao-encontrado',
        title: 'Página não encontrada · MindFlow',
        loadComponent: () => import('./features/errors/error-pages').then((m) => m.NotFoundPage),
      },
      {
        path: '**',
        title: 'Página não encontrada · MindFlow',
        loadComponent: () => import('./features/errors/error-pages').then((m) => m.NotFoundPage),
      },
    ],
  },
];
