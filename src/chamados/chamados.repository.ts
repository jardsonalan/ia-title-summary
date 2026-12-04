import { Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { PropostaIa, RegistroChamadoResumo } from "./chamado-resumo.types";

@Injectable()
export class ChamadosRepository {
  private readonly itens = new Map<string, RegistroChamadoResumo>();

  criar(textoOriginal: string, propostaIa: PropostaIa): RegistroChamadoResumo {
    const agora = new Date().toISOString();
    const registro: RegistroChamadoResumo = {
      id: randomUUID(),
      textoOriginal,
      propostaIa,
      resultadoFinal: null,
      status: "proposto",
      motivoRejeicao: null,
      revisadoPor: null,
      criadoEm: agora,
      atualizadoEm: agora,
    };

    this.itens.set(registro.id, registro);
    return registro;
  }

  buscar(id: string): RegistroChamadoResumo | undefined {
    return this.itens.get(id);
  }

  listar(): RegistroChamadoResumo[] {
    return [...this.itens.values()].sort((a, b) =>
      b.criadoEm.localeCompare(a.criadoEm),
    );
  }

  salvar(registro: RegistroChamadoResumo): RegistroChamadoResumo {
    registro.atualizadoEm = new Date().toISOString();
    this.itens.set(registro.id, registro);
    return registro;
  }
}
