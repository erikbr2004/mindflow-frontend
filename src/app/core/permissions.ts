// The nine permissions of the API (table permissions): ROLE_<ACTION>_<AREA>

export const PERMISSION_AREAS = [
  { key: 'USER', label: 'Usuários' },
  { key: 'PROJECT', label: 'Projetos' },
  { key: 'TASK', label: 'Tarefas' },
] as const;

export const PERMISSION_ACTIONS = [
  { key: 'SEARCH', label: 'Consultar' },
  { key: 'SAVE', label: 'Salvar' },
  { key: 'REMOVE', label: 'Remover' },
] as const;

const DESCRIPTIONS: Record<string, string> = {
  ROLE_SEARCH_USER: 'Consultar usuários',
  ROLE_SAVE_USER: 'Gerenciar usuários e permissões',
  ROLE_REMOVE_USER: 'Excluir usuários',
  ROLE_SEARCH_PROJECT: 'Consultar projetos',
  ROLE_SAVE_PROJECT: 'Criar e editar projetos',
  ROLE_REMOVE_PROJECT: 'Excluir projetos',
  ROLE_SEARCH_TASK: 'Consultar tarefas',
  ROLE_SAVE_TASK: 'Criar e editar tarefas',
  ROLE_REMOVE_TASK: 'Excluir tarefas',
};

export function describePermission(permission: string): string {
  return DESCRIPTIONS[permission] ?? permission;
}
