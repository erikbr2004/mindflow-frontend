# MindFlow — front-end (Angular)

Interface web do **MindFlow**, sistema de gerenciamento de projetos e tarefas. É o projeto final da disciplina Tecnologia em Desenvolvimento de Sistemas (UTFPR, 2º semestre de 2026).

O front-end consome a API REST do MindFlow, que é um projeto separado e tem o próprio README.

## Descrição do sistema

Com o MindFlow, o usuário cria projetos, monta a equipe de cada um e acompanha as tarefas por status, prioridade, prazo e responsável. As telas são:

| Rota | Tela |
|---|---|
| `/login`, `/cadastro` | Entrar e criar conta |
| `/dashboard` | Totais por status, tarefas atrasadas, prazos da semana e gráfico |
| `/projetos` | Projetos de que o usuário participa, com busca e filtro |
| `/projetos/:id` | Projeto em três abas: Quadro (arrastar uma tarefa muda o status dela), Lista e Equipe |
| `/projetos/novo`, `/projetos/:id/editar` | Formulário de projeto. O dono pode transferir o projeto para outro usuário |
| `/tarefas` | Tarefas de todos os projetos do usuário, com filtros na URL, paginação e ordenação |
| `/tarefas/:id`, `/tarefas/nova`, `/tarefas/:id/editar` | Detalhe e formulário de tarefa |
| `/perfil` | Nome, e-mail e senha do próprio usuário |
| `/usuarios` | Administração de usuários e permissões (só administradores) |
| `/acesso-negado`, `/nao-encontrado` | Páginas de erro 403 e 404 |

O botão de sol e lua alterna entre o modo claro e o escuro. A escolha fica salva no navegador.

## Tecnologias utilizadas

| Tecnologia | Uso |
|---|---|
| Angular 22.3 | Framework: componentes *standalone*, *signals*, modo *zoneless* e rotas carregadas sob demanda |
| Angular Material 22.3 e CDK | Componentes visuais, e o arrastar e soltar do quadro |
| Chart.js 4.6 | Gráfico de tarefas por status no dashboard |
| RxJS 7.8 | Requisições HTTP e fluxos assíncronos |
| TypeScript 6.0 | Linguagem, em modo estrito |
| Angular CLI e npm | Servidor de desenvolvimento, build e dependências |

## Pré-requisitos

- Node.js 22.22.3 ou mais recente na linha 22, ou 24.15 ou mais recente na linha 24. Foi testado com o Node 24.22.1. O npm já vem com o Node.
- A API do MindFlow rodando em `http://localhost:8080`, no perfil padrão `oauth-security`.

## Banco de dados

O front-end não acessa o banco de dados: todos os dados passam pela API. Para configurar o MySQL, siga a seção **Configurar o banco de dados** do README da API.

Em resumo:

- MySQL 8 em `localhost:3306`, com o usuário `root` e a senha `root`.
- Quando a API sobe, ela cria o banco `tds`, e o Flyway cria as tabelas e insere os dados de exemplo.

## Como executar

1. Suba a API. Na pasta do projeto da API, rode `.\mvnw.cmd spring-boot:run`.
2. Na primeira vez, instale as dependências do front-end:

   ```bash
   npm install
   ```

3. Suba o front-end:

   ```bash
   npm start
   ```

4. Abra **http://localhost:4200** no navegador. Use `localhost`, não `127.0.0.1`: essa é a origem liberada no CORS da API, e o cookie da sessão depende dela.

Para gerar a versão de produção, rode `npm run build`. A saída fica em `dist/tds-front-end`.

O endereço da API e o cliente OAuth2 ficam em `src/environments/environment.ts`:

```ts
export const environment = {
  apiUrl: 'http://localhost:8080',
  oauthClientId: 'mindflow-web',
  oauthClientSecret: 'web@123',
};
```

Se a API estiver em outro endereço, mude o `apiUrl`. Se o front-end rodar em outra origem, acrescente essa origem em `mindflow.security.allowed-origins`, no `application.properties` da API.

## Usuários iniciais

Os usuários abaixo são criados pelas migrações da API. **Todos têm a senha `123456`.** Ana e Elisa são administradoras e veem o menu **Usuários**.

| Usuário | E-mail (login) | Tipo |
|---|---|---|
| Ana Souza | `ana.souza@email.com` | Administradora |
| Bruno Lima | `bruno.lima@email.com` | Comum |
| Carla Mendes | `carla.mendes@email.com` | Comum |
| Diego Ferreira | `diego.ferreira@email.com` | Comum |
| Elisa Rocha | `elisa.rocha@email.com` | Administradora |

Também é possível criar uma conta nova na tela **Criar conta**. A conta nova é de usuário comum.

## Autenticação

O front-end usa o perfil `oauth-security` da API: OAuth2 com o *password flow* e tokens JWT.

- **Login**: um `POST /oauth2/token` com `grant_type=password`.
  - O e-mail e a senha do usuário vão no corpo do formulário.
  - O cliente `mindflow-web` se identifica por HTTP Basic, com o id e o segredo definidos em `environment.ts`.
- **Access token**: é um JWT que vale 30 minutos.
  - Fica só na memória do app, nunca no `localStorage`, onde um script injetado poderia lê-lo.
  - O nome, o id, o e-mail e as permissões do usuário são lidos dos *claims* do próprio token.
- **Refresh token**: fica no cookie `HttpOnly` que a API envia e vale 1 dia.
  - O JavaScript nunca vê esse cookie. As chamadas a `/oauth2/*` usam `withCredentials`, para que o navegador envie e guarde o cookie.
  - Ao recarregar a página, o app renova a sessão por esse cookie antes de abrir a primeira tela.
  - O `localStorage` guarda só a marca `mindflow.session`, que indica que há uma sessão a renovar. Ela não contém token.
- **Interceptor** (`core/auth/auth.interceptor.ts`):
  - Coloca o cabeçalho `Authorization: Bearer <token>` em cada requisição.
  - Coloca `Accept-Language: pt-BR`, para a API responder em português.
  - Num 401, renova o token uma única vez e repete a requisição. Se várias requisições recebem 401 ao mesmo tempo, todas esperam a mesma renovação.
  - Se a renovação falhar, o usuário volta ao login. Depois de entrar de novo, ele volta à página onde estava.
- **Logout**: um `POST /oauth2/revoke`, que invalida o refresh token na API e apaga o cookie.
- **Guards** (`core/auth/guards.ts` e `shared/confirm.ts`):

  | Guard | Função |
  |---|---|
  | `authGuard` | Exige login. Sem sessão, manda para `/login?voltar=<página>` |
  | `guestGuard` | Quem já está logado vai direto de `/login` e `/cadastro` para `/dashboard` |
  | `permissionGuard` | Protege `/usuarios`, que exige `ROLE_SAVE_USER`. Sem a permissão, manda para `/acesso-negado` |
  | `pendingChangesGuard` | Nos formulários, pede confirmação antes de sair com alterações não salvas |

- **Permissões**: a diretiva `*appHasPermission` esconde os botões de ações que o usuário não pode fazer. Mesmo assim, quem decide o acesso é sempre a API.
- **Troca de e-mail**: ao trocar o próprio e-mail no perfil, o usuário precisa entrar de novo, porque o e-mail é o login dele.

O segredo do cliente em `environment.ts` fica visível no navegador. Isso é aceitável para o *password flow* usado na disciplina. Um app em produção usaria o *authorization code flow* com PKCE.

## Estrutura

```
src/app/
├── core/       autenticação, serviços da API, modelos, tema, ícones e tradução do Material
├── shared/     selos de status e prioridade, tabela de tarefas, confirmação e diretiva de permissão
├── layout/     moldura com o menu lateral, que vira menu ☰ no celular
└── features/   auth, dashboard, projects, tasks, users, errors
```
