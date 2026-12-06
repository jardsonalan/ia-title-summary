import { Routes } from '@angular/router';
import { autenticadoGuard, inicioGuard, papelGuard, visitanteGuard } from './auth/auth.guards';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [visitanteGuard],
    loadComponent: () => import('./auth/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: '',
    canActivate: [autenticadoGuard],
    loadComponent: () => import('./shell/shell.component').then((m) => m.ShellComponent),
    children: [
      {
        path: 'solicitante',
        canActivate: [papelGuard('SOLICITANTE')],
        loadComponent: () =>
          import('./chamados/chat-resumo/chat-resumo.component').then((m) => m.ChatResumoComponent),
      },
      {
        path: 'atendente',
        canActivate: [papelGuard('ATENDENTE')],
        loadComponent: () =>
          import('./fila-atendimento/fila-atendimento.component').then(
            (m) => m.FilaAtendimentoComponent,
          ),
      },
      { path: '', pathMatch: 'full', canActivate: [inicioGuard], children: [] },
    ],
  },
  { path: '**', redirectTo: '' },
];
