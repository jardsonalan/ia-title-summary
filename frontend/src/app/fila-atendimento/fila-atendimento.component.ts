import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ChamadosService,
  RegistroChamadoResumo,
  StatusChamadoResumo,
} from '../chamados/chamados.service';

type Filtro = StatusChamadoResumo | 'todos';

@Component({
  selector: 'app-fila-atendimento',
  standalone: true,
  imports: [FormsModule, DecimalPipe],
  templateUrl: './fila-atendimento.component.html',
  styleUrl: './fila-atendimento.component.css',
})
export class FilaAtendimentoComponent implements OnInit {
  protected readonly chamados = inject(ChamadosService);

  readonly filtros: { valor: Filtro; rotulo: string }[] = [
    { valor: 'proposto', rotulo: 'Pendentes' },
    { valor: 'aprovado', rotulo: 'Aprovados' },
    { valor: 'rejeitado', rotulo: 'Rejeitados' },
    { valor: 'todos', rotulo: 'Todos' },
  ];

  readonly registros = signal<RegistroChamadoResumo[]>([]);
  readonly filtro = signal<Filtro>('proposto');
  readonly selecionadoId = signal<string | null>(null);
  readonly erro = signal<string | null>(null);
  readonly carregando = signal(false);
  readonly salvando = signal(false);

  readonly modo = signal<'ver' | 'corrigir' | 'rejeitar'>('ver');
  rascunhoTitulo = '';
  rascunhoResumo = '';
  rascunhoPontos = '';
  motivo = '';

  readonly fila = computed(() => {
    const filtro = this.filtro();
    return this.registros().filter((r) => filtro === 'todos' || r.status === filtro);
  });
  readonly pendentes = computed(
    () => this.registros().filter((r) => r.status === 'proposto').length,
  );
  readonly selecionado = computed(
    () => this.registros().find((r) => r.id === this.selecionadoId()) ?? null,
  );

  async ngOnInit() {
    await this.carregar();
  }

  async carregar(): Promise<void> {
    this.carregando.set(true);
    try {
      this.registros.set(await this.chamados.listar());
      this.erro.set(null);
    } catch (error) {
      this.erro.set(error instanceof Error ? error.message : 'Falha ao carregar a fila');
    } finally {
      this.carregando.set(false);
    }
  }

  escolherFiltro(filtro: Filtro): void {
    this.filtro.set(filtro);
    this.selecionadoId.set(null);
  }

  abrir(registro: RegistroChamadoResumo): void {
    this.selecionadoId.set(registro.id);
    this.modo.set('ver');
    this.erro.set(null);
  }

  iniciarCorrecao(registro: RegistroChamadoResumo): void {
    this.rascunhoTitulo = registro.propostaIa.titulo;
    this.rascunhoResumo = registro.propostaIa.resumo;
    this.rascunhoPontos = registro.propostaIa.pontosImportantes.join('\n');
    this.modo.set('corrigir');
  }

  iniciarRejeicao(): void {
    this.motivo = '';
    this.modo.set('rejeitar');
  }

  voltar(): void {
    this.modo.set('ver');
  }

  confirmar(registro: RegistroChamadoResumo): Promise<void> {
    return this.executar(() => this.chamados.confirmar(registro.id));
  }

  salvarCorrecao(registro: RegistroChamadoResumo): Promise<void> {
    const pontosImportantes = this.rascunhoPontos
      .split('\n')
      .map((linha) => linha.trim())
      .filter(Boolean);

    return this.executar(() =>
      this.chamados.corrigir(registro.id, {
        titulo: this.rascunhoTitulo.trim(),
        resumo: this.rascunhoResumo.trim(),
        pontosImportantes,
      }),
    );
  }

  rejeitar(registro: RegistroChamadoResumo): Promise<void> {
    return this.executar(() =>
      this.chamados.rejeitar(registro.id, this.motivo.trim() || undefined),
    );
  }

  private async executar(acao: () => Promise<RegistroChamadoResumo>): Promise<void> {
    if (this.salvando()) return;

    this.salvando.set(true);
    this.erro.set(null);
    try {
      const atualizado = await acao();
      this.registros.update((lista) => lista.map((r) => (r.id === atualizado.id ? atualizado : r)));
      this.modo.set('ver');
    } catch (error) {
      this.erro.set(error instanceof Error ? error.message : 'Não foi possível concluir a ação');
      await this.carregar();
    } finally {
      this.salvando.set(false);
    }
  }
}
