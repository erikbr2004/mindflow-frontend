import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { toParams } from './http';
import {
  Page,
  Permission,
  Project,
  ProjectFilter,
  ProjectPayload,
  Task,
  TaskFilter,
  TaskPayload,
  TaskStatus,
  TaskSummary,
  User,
  UserFilter,
  UserPayload,
} from './models';

// One service per API resource. Each method is one endpoint; access rules are applied by the API

@Injectable({ providedIn: 'root' })
export class ProjectService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/projects`;

  // Only the projects the logged user takes part in, as owner or team member
  list(filter: ProjectFilter = {}): Observable<Page<Project>> {
    return this.http.get<Page<Project>>(this.url, { params: toParams(filter) });
  }

  get(id: number): Observable<Project> {
    return this.http.get<Project>(`${this.url}/${id}`);
  }

  create(payload: ProjectPayload): Observable<Project> {
    return this.http.post<Project>(this.url, payload);
  }

  update(id: number, payload: ProjectPayload): Observable<Project> {
    return this.http.put<Project>(`${this.url}/${id}`, payload);
  }

  delete(id: number): Observable<unknown> {
    return this.http.delete(`${this.url}/${id}`);
  }

  members(id: number): Observable<User[]> {
    return this.http.get<User[]>(`${this.url}/${id}/members`);
  }

  addMember(id: number, userId: number): Observable<User[]> {
    return this.http.put<User[]>(`${this.url}/${id}/members/${userId}`, null);
  }

  removeMember(id: number, userId: number): Observable<User[]> {
    return this.http.delete<User[]>(`${this.url}/${id}/members/${userId}`);
  }
}

@Injectable({ providedIn: 'root' })
export class TaskService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/tasks`;

  // Only tasks of the logged user's projects
  list(filter: TaskFilter = {}): Observable<Page<Task>> {
    return this.http.get<Page<Task>>(this.url, { params: toParams(filter) });
  }

  // Counts per status and overdue; the API ignores the status and overdue filters here
  summary(filter: TaskFilter = {}): Observable<TaskSummary> {
    return this.http.get<TaskSummary>(`${this.url}/summary`, { params: toParams(filter) });
  }

  get(id: number): Observable<Task> {
    return this.http.get<Task>(`${this.url}/${id}`);
  }

  create(payload: TaskPayload): Observable<Task> {
    return this.http.post<Task>(this.url, payload);
  }

  update(id: number, payload: TaskPayload): Observable<Task> {
    return this.http.put<Task>(`${this.url}/${id}`, payload);
  }

  updateStatus(id: number, status: TaskStatus): Observable<Task> {
    return this.http.patch<Task>(`${this.url}/${id}/status`, { status });
  }

  delete(id: number): Observable<unknown> {
    return this.http.delete(`${this.url}/${id}`);
  }
}

@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/users`;

  list(filter: UserFilter = {}): Observable<Page<User>> {
    return this.http.get<Page<User>>(this.url, { params: toParams(filter) });
  }

  get(id: number): Observable<User> {
    return this.http.get<User>(`${this.url}/${id}`);
  }

  // Public sign up: the API gives the new account the common user permissions
  create(payload: UserPayload): Observable<User> {
    return this.http.post<User>(this.url, payload);
  }

  update(id: number, payload: UserPayload): Observable<User> {
    return this.http.put<User>(`${this.url}/${id}`, payload);
  }

  delete(id: number): Observable<unknown> {
    return this.http.delete(`${this.url}/${id}`);
  }

  allPermissions(): Observable<Permission[]> {
    return this.http.get<Permission[]>(`${environment.apiUrl}/permissions`);
  }

  permissions(id: number): Observable<Permission[]> {
    return this.http.get<Permission[]>(`${this.url}/${id}/permissions`);
  }

  addPermission(id: number, permissionId: number): Observable<Permission[]> {
    return this.http.put<Permission[]>(`${this.url}/${id}/permissions/${permissionId}`, null);
  }

  removePermission(id: number, permissionId: number): Observable<Permission[]> {
    return this.http.delete<Permission[]>(`${this.url}/${id}/permissions/${permissionId}`);
  }
}
