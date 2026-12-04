# Documentação - Implementações

Registro das implementações feitas no projeto.

## Revisão humana do resumo

Esta etapa transforma a feature de título/resumo em um **fluxo com confirmação humana**. A IA só propõe; o atendente confirma, corrige ou rejeita no backend. Persistência em PostgreSQL fica para uma etapa posterior: os registros ficam **em memória** enquanto o processo do backend estiver ativo.

### Objetivo

Atender o requisito de revisão humana do projeto final:

| Pergunta | Resposta nesta etapa |
| --- | --- |
| O que exige confirmação? | Todo resultado com status `proposto` (com destaque quando `revisaoHumana: true`) |
| Quem pode confirmar? | Papel `atendente` (header `X-Papel`) |
| O que pode ser corrigido? | `titulo`, `resumo`, `pontosImportantes` — mesmo contrato da IA |
| Como a correção é registrada? | Repositório em memória (`ChamadosRepository`) |
| O que não é automático? | Nada passa de `proposto` para `aprovado`/`rejeitado` sem ação humana autorizada |

### Fluxo

```text
Usuário cola o texto do chamado
  → POST /chamados/resumir
  → IA gera proposta (status: proposto)
  → Angular exibe resultado + ações

Atendente (X-Papel: atendente)
  → Confirmar  PATCH /chamados/:id/confirmar
  → Corrigir   PATCH /chamados/:id/corrigir
  → Rejeitar   PATCH /chamados/:id/rejeitar

Consulta
  → GET /chamados   (lista registros desta execução do backend)
  → GET /chamados/:id
```

Estados possíveis:

- `proposto` — saída da IA, aguardando revisão
- `aprovado` — confirmado ou corrigido pelo atendente
- `rejeitado` — descartado pelo atendente (com motivo opcional)

### Arquivos envolvidos

#### Backend (`src/chamados/`)

| Arquivo | Função |
| --- | --- |
| `chamado-resumo.types.ts` | Tipos: status, proposta da IA, registro do fluxo |
| `chamados.repository.ts` | Armazenamento em memória (Map) |
| `revisao.policy.ts` | Autorização: só o papel `atendente` revisa |
| `dto/corrigir-resumo.dto.ts` | Body da correção (limites do contrato) |
| `dto/rejeitar-resumo.dto.ts` | Body da rejeição (motivo opcional) |
| `resumo.chamado.ts` | `interpretarResumo` + `validarCamposResumo` |
| `chamados.service.ts` | Orquestra resumir, listar e revisar |
| `chamados.controller.ts` | Rotas HTTP |
| `chamados.module.ts` | Registra o repositório |

CORS em `src/main.ts`: métodos `GET`, `POST`, `PATCH` e header `X-Papel`.

#### Frontend (`frontend/src/app/chamados/`)

| Arquivo | Função |
| --- | --- |
| `chamados.service.ts` | Cliente HTTP; envia `X-Papel: atendente` nas revisões |
| `chat-resumo/chat-resumo.component.*` | UI de proposta, edição, confirmação, rejeição e lista de registros |

### Contrato da proposta (inalterado)

A IA e a correção humana obedecem aos mesmos limites:

| Campo | Regra |
| --- | --- |
| `titulo` | 1 a 80 caracteres |
| `resumo` | 40 a 300 caracteres |
| `pontosImportantes` | no máximo 3 strings, cada uma 1 a 200 caracteres |
| `revisaoHumana` | booleano (na proposta da IA) |

Texto com menos de 40 caracteres força `revisaoHumana: true` no backend.

### Forma do registro

`POST /chamados/resumir` deixa de devolver só o JSON do resumo. Devolve um **registro**:

```json
{
  "id": "uuid",
  "textoOriginal": "...",
  "propostaIa": {
    "titulo": "...",
    "resumo": "...",
    "pontosImportantes": [],
    "revisaoHumana": false,
    "modelo": "..."
  },
  "resultadoFinal": null,
  "status": "proposto",
  "motivoRejeicao": null,
  "revisadoPor": null,
  "criadoEm": "...",
  "atualizadoEm": "..."
}
```

Após confirmar ou corrigir, `resultadoFinal` recebe título/resumo/pontos e `status` vira `aprovado`. Após rejeitar, `status` vira `rejeitado` e `motivoRejeicao` é preenchido.

### Como testar

#### Pela interface

1. Abra `http://localhost:4200`.
2. Cole um chamado e clique em **Resumir chamado**.
3. Use **Confirmar proposta**, **Corrigir** ou **Rejeitar**.
4. Veja o painel **Registros** à direita (atualiza após cada ação).

Na UI, o papel já é `atendente` (header fixo no serviço Angular).

#### Como atendente (API)

```bash
# criar proposta
curl -s http://localhost:3000/chamados/resumir \
  -H 'Content-Type: application/json' \
  -d '{"texto":"Não consigo emitir a segunda via do boleto no portal do aluno."}'

# confirmar (troque SEU_ID)
curl -s -X PATCH http://localhost:3000/chamados/SEU_ID/confirmar \
  -H 'Content-Type: application/json' \
  -H 'X-Papel: atendente'
```

#### Sem ser atendente (deve falhar com 403)

```bash
# sem header
curl -s -X PATCH http://localhost:3000/chamados/SEU_ID/confirmar \
  -H 'Content-Type: application/json'

# papel inválido
curl -s -X PATCH http://localhost:3000/chamados/SEU_ID/confirmar \
  -H 'Content-Type: application/json' \
  -H 'X-Papel: aluno'
```

#### Corrigir e rejeitar

```bash
curl -s -X PATCH http://localhost:3000/chamados/SEU_ID/corrigir \
  -H 'Content-Type: application/json' \
  -H 'X-Papel: atendente' \
  -d '{
    "titulo":"Segunda via do boleto indisponível",
    "resumo":"O solicitante não consegue emitir a segunda via do boleto no portal do aluno.",
    "pontosImportantes":["Não consegue emitir a segunda via"]
  }'

curl -s -X PATCH http://localhost:3000/chamados/SEU_ID/rejeitar \
  -H 'Content-Type: application/json' \
  -H 'X-Papel: atendente' \
  -d '{"motivo":"Texto insuficiente para a fila"}'
```

#### Listar

```bash
curl -s http://localhost:3000/chamados
```

### Docker

- Frontend: volume montado + `ng serve --poll` — mudanças no Angular recarregam sozinhas.
- Backend: `npm run start` **sem** watch — após mudar código Nest, reinicie:

```bash
docker compose restart backend
```

Não é necessário `down`/`up --build` só por mudança de código TypeScript, salvo alteração de `Dockerfile`, `docker-compose.yml` ou dependências.

### Limitações desta etapa

- Registros somem ao reiniciar o backend (memória, não PostgreSQL).
- Não há login real: o papel vem do header `X-Papel` (suficiente para demonstrar autorização no Nest).
- A UI demo sempre age como atendente; testes de 403 devem usar `curl` ou alterar temporariamente o header no frontend.

### Próximo passo (quando houver tempo)

Trocar `ChamadosRepository` por persistência em PostgreSQL (migration + tabela espelhando `RegistroChamadoResumo`), mantendo as mesmas rotas e a mesma UI.
