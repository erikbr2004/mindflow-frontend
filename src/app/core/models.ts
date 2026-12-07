// Types of the MindFlow API (JSON returned by the Spring Boot back-end) and their Portuguese labels

export type TaskStatus = 'PENDENTE' | 'EM_ANDAMENTO' | 'CONCLUIDA';
export type TaskPriority = 'BAIXA' | 'MEDIA' | 'ALTA';

export const TASK_STATUSES: readonly TaskStatus[] = ['PENDENTE', 'EM_ANDAMENTO', 'CONCLUIDA'];
export const TASK_PRIORITIES: readonly TaskPriority[] = ['BAIXA', 'MEDIA', 'ALTA'];

export const STATUS_LABELS: Record<TaskStatus, string> = {
  PENDENTE: 'Pendente',
  EM_ANDAMENTO: 'Em andamento',
  CONCLUIDA: 'Concluída',
};

// Plural labels for filters and dashboard cards
export const STATUS_PLURAL_LABELS: Record<TaskStatus, string> = {
  PENDENTE: 'Pendentes',
  EM_ANDAMENTO: 'Em andamento',
  CONCLUIDA: 'Concluídas',
};

// CSS suffix of each status (st-pend, dot-and, ...), defined in styles.scss
export const STATUS_CSS: Record<TaskStatus, string> = {
  PENDENTE: 'pend',
  EM_ANDAMENTO: 'and',
  CONCLUIDA: 'conc',
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  BAIXA: 'Baixa',
  MEDIA: 'Média',
  ALTA: 'Alta',
};

export interface User {
  id: number;
  name: string;
  email: string;
}

export interface Project {
  id: number;
  name: string;
  description: string | null;
  createdAt: string;
  user: User;
  members: User[];
}

// The project inside a task comes without the team
export type TaskProject = Omit<Project, 'members'>;

export interface Task {
  id: number;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  createdAt: string;
  dueDate: string | null;
  project: TaskProject;
  user: User | null;
  overdue: boolean;
}

export interface Page<T> {
  content: T[];
  page: {
    size: number;
    number: number;
    totalElements: number;
    totalPages: number;
  };
}

export interface TaskSummary {
  total: number;
  byStatus: Record<TaskStatus, number>;
  overdue: number;
}

export interface Permission {
  id: number;
  description: string;
}

// ---------- Filters (query string of the list endpoints) ----------
export interface PageRequest {
  page?: number;
  size?: number;
  sort?: string | string[];
}

export interface ProjectFilter extends PageRequest {
  name?: string;
  ownerId?: number;
  userId?: number;
}

export interface TaskFilter extends PageRequest {
  title?: string;
  projectId?: number;
  userId?: number;
  status?: TaskStatus;
  priority?: TaskPriority;
  overdue?: boolean;
  dueDateFrom?: string;
  dueDateTo?: string;
}

export interface UserFilter extends PageRequest {
  name?: string;
  email?: string;
}

// ---------- Request bodies ----------
export interface ProjectPayload {
  name: string;
  description: string | null;
  // Only on update: transfers the project to this user
  user?: { id: number };
}

export interface TaskPayload {
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  project: { id: number };
  // null makes the project owner the responsible user
  user: { id: number } | null;
}

export interface UserPayload {
  name: string;
  email: string;
  // Required on sign up; on update, leaving it out keeps the current password
  password?: string;
}

export function isTaskStatus(value: unknown): value is TaskStatus {
  return typeof value === 'string' && (TASK_STATUSES as readonly string[]).includes(value);
}

export function isTaskPriority(value: unknown): value is TaskPriority {
  return typeof value === 'string' && (TASK_PRIORITIES as readonly string[]).includes(value);
}
