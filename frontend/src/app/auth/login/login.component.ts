import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  email = '';
  senha = '';
  readonly entrando = signal(false);
  readonly erro = signal<string | null>(null);

  async entrar(): Promise<void> {
    if (this.entrando()) return;

    this.entrando.set(true);
    this.erro.set(null);
    try {
      await this.auth.login(this.email.trim(), this.senha);
      await this.router.navigateByUrl(this.auth.rotaInicial(this.auth.papel()));
    } catch (error) {
      this.erro.set(
        error instanceof TypeError
          ? 'Não foi possível conectar ao servidor. Verifique se o backend está no ar.'
          : error instanceof Error
            ? error.message
            : 'Não foi possível entrar.',
      );
    } finally {
      this.senha = '';
      this.entrando.set(false);
    }
  }
}
