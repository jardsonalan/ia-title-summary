import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from '../auth/auth.service';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet],
  template: `
    <div class="shell">
      <header class="barra">
        <span class="usuario">
          {{ auth.usuario()?.nome }}
          <small class="papel">{{
            auth.papel() === 'ATENDENTE' ? 'Atendente' : 'Solicitante'
          }}</small>
        </span>
        <button type="button" (click)="auth.sair()">Sair</button>
      </header>
      <router-outlet />
    </div>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .shell {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      min-height: 100%;
    }
    .barra {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0.5rem 0.9rem;
      background: #fff;
      border: 1px solid #d5dee7;
      border-radius: 0.75rem;
    }
    .papel {
      margin-left: 0.5rem;
      padding: 0.1rem 0.5rem;
      color: #0b5f56;
      background: #e6f3f1;
      border-radius: 999px;
    }
    button {
      padding: 0.35rem 0.8rem;
      font: inherit;
      color: #14202b;
      background: #fff;
      border: 1px solid #d5dee7;
      border-radius: 0.5rem;
      cursor: pointer;
    }
  `,
})
export class ShellComponent {
  protected readonly auth = inject(AuthService);
}
