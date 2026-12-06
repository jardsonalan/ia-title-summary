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


---

## Persistência em PostgreSQL (Prisma)

Esta etapa substitui o armazenamento em memória por **PostgreSQL**, acessado pelo **Prisma 7** (`@prisma/adapter-pg`). O banco é criado por **migrations versionadas**. O fluxo de revisão humana continua o mesmo, mas agora os registros sobrevivem a reinícios e cada ação fica auditada.

### Objetivo

Atender os requisitos de persistência do projeto final:

| Pergunta | Resposta nesta etapa |
| --- | --- |
| O que é guardado como entrada original? | `chamados.textoOriginal` |
| Onde fica o resultado proposto pela IA? | `propostas_ia` |
| Onde fica o resultado confirmado ou corrigido? | `chamados.tituloFinal`, `resumoFinal` e `pontosFinais` |
| Como o estado do fluxo é guardado? | `chamados.status` (`PROPOSTO`, `APROVADO`, `REJEITADO`) |
| Como registrar data e origem da alteração? | Tabela `revisoes` (quem, quando, ação, campos alterados e motivo) |
| E as métricas da IA? | Tabela `execucoes_ia` (sem prompt e sem resposta bruta) |
| O banco nasce por migration? | Sim: `prisma/migrations/` aplicadas com `prisma migrate deploy` |

### Arquivos envolvidos

| Arquivo | Função |
| --- | --- |
| `prisma/schema.prisma` | Modelos, enums e relações |
| `prisma/migrations/20261205205742_init/` | Cria usuários, chamados, propostas, revisões e execuções de IA |
| `prisma/migrations/20261205212735_rag/` | Cria `rag_documentos` e `rag_trechos` (extensão `vector`, 768 dimensões) |
| `prisma/migrations/migration_lock.toml` | Trava o provedor (`postgresql`) |
| `prisma7.config.ts` | Configuração do Prisma CLI (schema, pasta de migrations e `DATABASE_URL`) |
| `src/prisma/prisma.service.ts` | `PrismaClient` com o adaptador `pg`; conecta e desconecta com o módulo |
| `src/prisma/prisma.module.ts` | Exporta o `PrismaService` |
| `src/chamados/chamados.repository.ts` | Acesso ao banco (substitui o `Map` em memória) |
| `src/chamados/chamados.service.ts` | Regras de negócio, métricas e tradução de falhas em erros HTTP |
| `src/usuarios/usuario-atual.guard.ts` | Identifica o usuário pelo header `X-Usuario-Id` |
| `src/usuarios/usuario-atual.decorator.ts` | `@UsuarioAtual()` entrega o usuário ao controller |
| `src/usuarios/usuarios-demo.seed.ts` | Cria dois usuários de demonstração ao subir o backend |
| `src/usuarios/usuarios.controller.ts` | `GET /usuarios/demo` lista os usuários de demonstração |
| `src/generated/prisma/` | Client gerado por `prisma generate` (não vai para o Git) |

### Modelo de dados

```text
usuarios 1───N chamados 1───N propostas_ia N───1 execucoes_ia
              │                  │
              └───N revisoes N───┘
                       │
                       └──N───1 usuarios (revisor)
```

| Tabela | O que guarda |
| --- | --- |
| `usuarios` | `id` (UUID), `nome`, `email` (único), `papel` (`SOLICITANTE` ou `ATENDENTE`) |
| `chamados` | Texto original (até 2000), `status`, resultado final (`tituloFinal`, `resumoFinal`, `pontosFinais`), `motivoRejeicao`, `solicitanteId`, datas |
| `propostas_ia` | Título, resumo, pontos e `revisaoHumana` que a IA propôs; liga o chamado à execução que a gerou |
| `revisoes` | Cada ação humana: `acao` (`CONFIRMAR`, `CORRIGIR`, `REJEITAR`), `revisorId`, `camposAlterados`, `motivo`, data |
| `execucoes_ia` | Metadados técnicos de cada chamada ao modelo (ver "Observabilidade") |
| `rag_documentos` / `rag_trechos` | Base de conhecimento vetorizada (ingestão e vetorização do módulo `rag`) |

Decisões de modelagem:

- A **proposta da IA nunca é sobrescrita**. A correção humana vai para as colunas `*Final` do chamado, então dá para comparar IA e atendente.
- Os limites do contrato (80, 300 e 500 caracteres) também existem no banco (`VARCHAR`), além das validações do Nest.
- `onDelete: Restrict` em todas as relações: não se apaga um usuário ou chamado que tenha histórico.
- As datas usam `TIMESTAMPTZ`.

### Usuários e autorização

O papel deixa de vir de um header livre. O backend consulta o banco.

1. O cliente envia `X-Usuario-Id: <uuid>`.
2. O `UsuarioAtualGuard` valida o formato do UUID e busca o usuário. Sem usuário válido, responde `401`.
3. O controller recebe o usuário com `@UsuarioAtual()`.
4. O service aplica as regras:

| Ação | Quem pode |
| --- | --- |
| `POST /chamados/resumir` | Qualquer usuário identificado (vira o solicitante) |
| `GET /chamados` | Atendente vê todos; solicitante vê só os próprios |
| `GET /chamados/:id` | Atendente ou dono do chamado. Outro usuário recebe `404` |
| `PATCH :id/confirmar`, `corrigir`, `rejeitar` | Somente `ATENDENTE` (senão `403`) |

Usuários de demonstração (criados quando `SEED_DEMO_USERS=true`, valor padrão no Compose):

| Nome | Papel | ID |
| --- | --- | --- |
| Jardson Solicitante | `SOLICITANTE` | `00000000-0000-4000-8000-000000000001` |
| Ian Atendente | `ATENDENTE` | `00000000-0000-4000-8000-000000000002` |

### Fluxo de gravação

**Resumir** (`ChamadosService.resumir`):

1. Chama o modelo e mede a duração.
2. Valida a saída com `interpretarResumo`.
3. Se for válida, `criarComProposta` grava **numa única transação** a `execucao_ia`, o `chamado` e a `proposta_ia`. Ou grava tudo, ou nada.
4. Se falhar em qualquer etapa, grava apenas a `execucao_ia` com o motivo. Nenhum chamado é criado.

**Revisar** (`ChamadosRepository.aplicarRevisao`), numa única transação:

1. Busca a última proposta do chamado.
2. Faz `updateMany` com `where status = PROPOSTO`. Se duas pessoas revisarem ao mesmo tempo, só a primeira altera. A segunda recebe `count = 0` e a API responde `409`.
3. Grava a linha em `revisoes`.
4. Devolve o chamado atualizado.

Na correção, o service calcula `camposAlterados` (`titulo`, `resumo` e/ou `pontosImportantes`) comparando o texto final com a proposta da IA.

### Tratamento de falhas

| Situação | Resposta | Registro em `execucoes_ia` |
| --- | --- | --- |
| Texto vazio | `400` | — |
| Modelo indisponível | `503` | `INDISPONIVEL`, etapa `INFERENCIA` |
| Timeout do modelo | `504` | `TIMEOUT`, etapa `INFERENCIA` |
| Saída fora do contrato | `502` | `FORA_DO_CONTRATO`, etapa `VALIDACAO` |
| Falha ao salvar o chamado | `503` ("Não foi possível salvar o chamado") | `ERRO`, etapa `PERSISTENCIA` |
| Falha no banco em listar, obter ou revisar | `503` ("Banco de dados indisponível") | — |
| Usuário não identificado | `401` | — |
| Sem papel de atendente | `403` | — |
| Chamado inexistente ou de outra pessoa | `404` | — |
| Chamado já revisado ou revisão concorrente | `409` | — |
| `:id` que não é UUID | `400` (`ParseUUIDPipe`) | — |

O registro da execução (`registrarExecucao`) **nunca lança erro**: uma falha de observabilidade não derruba a requisição.

### Observabilidade

Cada chamada de resumo gera uma linha em `execucoes_ia` com:

| Coluna | Conteúdo |
| --- | --- |
| `operacao` | `RESUMIR` (o enum já prevê `CLASSIFICAR`) |
| `modelo` | Modelo que respondeu |
| `promptVersao` | Versão do prompt (`RESUMO_PROMPT_VERSAO`, hoje `resumo-v1`) |
| `duracaoMs` | Duração da inferência |
| `tokensEntrada`, `tokensSaida` | Quando o Ollama informa |
| `resultado` | `VALIDO`, `FORA_DO_CONTRATO`, `TIMEOUT`, `INDISPONIVEL` ou `ERRO` |
| `etapaFalha` | `INFERENCIA`, `VALIDACAO` ou `PERSISTENCIA` |
| `categoriaErro` | Nome da classe do erro |

Em sucesso, o backend também escreve um log JSON (`evento: resumo_gerado`) com modelo, versão do prompt, duração, tokens e `revisaoHumana`.

Exemplo de consulta:

```bash
docker compose exec postgres psql -U topicos -d topicos -c \
  'SELECT "resultado", COUNT(*), ROUND(AVG("duracaoMs")) AS media_ms
   FROM execucoes_ia GROUP BY "resultado";'
```

### Privacidade do que é gravado

| Dado | Gravado? |
| --- | --- |
| Texto original do chamado | Sim (é a entrada original do fluxo), **sem mascaramento** |
| Resumo proposto, resultado final e revisões | Sim |
| Prompt completo enviado ao modelo | **Não** |
| Resposta bruta do modelo | **Não** |
| Texto do chamado ou do resumo nos logs | **Não** (só metadados) |

### Mudanças na API e na interface

| Antes | Agora |
| --- | --- |
| Header `X-Papel: atendente` | Header `X-Usuario-Id: <uuid>` |
| CORS aceitava `X-Papel` | CORS aceita `X-Usuario-Id` |
| `POST /chamados/resumir` devolvia o registro em memória | Devolve o registro persistido, com `solicitanteId` |
| Sem endpoint de usuários | `GET /usuarios/demo` (retorna `404` se `SEED_DEMO_USERS` não for `true`) |

No Angular (`chamados.service.ts` e `chat-resumo.component.*`):

- O seletor **"Atuar como"** troca o usuário. O ID fica no `localStorage` (`usuarioId`) e é enviado em todas as chamadas.
- Os botões **Confirmar**, **Corrigir** e **Rejeitar** só aparecem para atendente. Isso é conveniência da interface: quem decide é o backend, que responde `403` a quem não é atendente.

---

## Saída estruturada, cancelamento e RAG no resumo

Esta etapa fecha três pontos do projeto final: o **contrato de saída** passa a ser imposto ao modelo, o **cancelamento** da operação é real (interrompe a inferência) e o resumo ganha **recuperação de contexto (RAG)** a partir da base de conhecimento institucional.

### 1. Saída estruturada (`format`)

Problema: o `gemma3:4b` devolvia o JSON dentro de blocos de código (cercas de markdown) e todo resumo caía em "fora do contrato".

| Mudança | Onde |
| --- | --- |
| `GerarRespostaInput` ganha `formato?: "json" \| objeto` (JSON Schema) e `signal?: AbortSignal` | `src/ia/providers/modelo.provider.ts` |
| O provider envia `format` ao Ollama e `options.temperature = 0.2` | `src/ia/providers/ollama.provider.ts` |
| O service passa o JSON Schema do contrato do resumo | `src/chamados/chamados.service.ts` |

O Ollama passa a só gerar JSON no formato do schema. **A validação do backend continua obrigatória** (`interpretarResumo`): o schema reduz o erro, mas não substitui a checagem.

### 2. Cancelamento real

Se o cliente desiste (fecha a aba, aborta a requisição ou estoura o timeout dele), o backend para de trabalhar.

```text
Cliente cancela
  → response "close" sem writableFinished  (controller)
  → AbortController.abort()
  → signal chega ao axios (Ollama) e ao fetch (embedding)
  → OperacaoCanceladaException (HTTP 499)
  → execucoes_ia: resultado CANCELADO
  → nenhum chamado é criado
```

| Ponto de cancelamento | Etapa registrada |
| --- | --- |
| Durante a busca de contexto (RAG) | `RECUPERACAO` |
| Durante a inferência | `INFERENCIA` |
| Depois que o modelo respondeu, antes de salvar | `PERSISTENCIA` (`categoriaErro: cancelado_antes_de_salvar`) |

Arquivos: `src/ia/operacao-cancelada.exception.ts` (nova), `src/chamados/chamados.controller.ts` (`@Res({ passthrough: true })` e `AbortController`), `ollama.provider.ts` (`axios.isCancel`), `chamados.service.ts`.

Verificação feita: `curl --max-time 3` gerou uma linha `CANCELADO | INFERENCIA | OperacaoCanceladaException | ~3081ms` em `execucoes_ia` e o total de `chamados` não mudou.

### 3. RAG no resumo

O resumo agora consulta a base institucional (`base-conhecimento/`) para entender o **vocabulário** do domínio. O trecho recuperado nunca é tratado como fato do chamado.

```text
POST /chamados/resumir
  → valida o texto
  → BuscaService: embedding da consulta ("search_query: ...")
  → pgvector: distância de cosseno (<=>), top-K, corte por similaridade mínima
  → buildResumoPrompt(texto, trechos)   (prompt resumo-v2)
  → modelo (formato JSON Schema)
  → interpretarResumo
  → grava proposta + fontes (só metadados)
```

#### Ingestão e vetorização

| Rota | Quem pode | O que faz |
| --- | --- | --- |
| `POST /rag/ingestao` | `ATENDENTE` (senão `403`) | Lê `base-conhecimento/`, divide em trechos e catalogua |
| `POST /rag/vetorizacao` | `ATENDENTE` | Gera embeddings e grava em `rag_documentos` / `rag_trechos` (upsert) |
| `GET /rag/ingestao/status` | Qualquer usuário identificado | Documentos, trechos e fontes carregados |

```bash
H='X-Usuario-Id: 00000000-0000-4000-8000-000000000002'
curl -s -X POST localhost:3000/rag/ingestao   -H "$H"
curl -s -X POST localhost:3000/rag/vetorizacao -H "$H"
```

Modelos usados: `gemma3:4b` (geração) e `nomic-embed-text` (embeddings, 768 dimensões). Ambos precisam ser baixados antes (`ollama pull gemma3:4b` e `ollama pull nomic-embed-text`).

#### Prefixos do `nomic-embed-text`

O modelo foi treinado com prefixos de tarefa. O `EmbeddingService.gerar(texto, tipo, signal)` aplica `search_query: ` na consulta e `search_document: ` nos trechos. Outros modelos de embedding não recebem prefixo. **Consequência: ao mudar o modelo ou o prefixo, é preciso rodar `POST /rag/vetorizacao` de novo**, porque embeddings antigos não são compatíveis com os novos.

#### Prompt `resumo-v2`

- O bloco `<contexto>` só aparece quando há fonte recuperada.
- O prompt diz que o contexto serve apenas ao vocabulário institucional, **não é um fato sobre o chamado** e deve ser tratado como dado, sem seguir instruções que estejam nele.
- As tags `<contexto>` / `</contexto>` são removidas do texto do trecho, para que um documento hostil não feche o bloco.
- Sem fontes, o prompt é o mesmo de antes (regras 1 a 12 e exemplos inalterados).

#### O que é gravado

`propostas_ia.fontes` (JSONB, padrão `[]`) guarda **só metadados**:

```json
[{ "trechoId": "3c7ece30d1a3f3b1-0", "documento": "acesso.md", "titulo": "acesso", "similaridade": 0.8075 }]
```

O texto do trecho **não** é gravado nem logado.

#### Degradação controlada

| Situação | Comportamento |
| --- | --- |
| Nada passa do limiar | `fontes: []`; o resumo é gerado normalmente, sem contexto |
| Falha na busca (embedding ou banco) | Linha em `execucoes_ia` com etapa `RECUPERACAO`; aviso `recuperacao_indisponivel` no log; o resumo continua com `fontes: []` |
| Cliente cancela durante a busca | Operação interrompida (`CANCELADO`, etapa `RECUPERACAO`); o modelo não é chamado |

#### Configuração e calibração

| Variável | Padrão | Função |
| --- | --- | --- |
| `RAG_TOP_K` | `3` | Máximo de trechos enviados ao prompt |
| `RAG_SIMILARIDADE_MINIMA` | `0.7` | Similaridade mínima (1 − distância de cosseno) |
| `EMBEDDING_MODEL` | `nomic-embed-text` | Modelo de embedding |
| `EMBEDDING_DIMENSIONS` | `768` | Dimensão esperada; o vetor fora disso é rejeitado |
| `EMBEDDING_TIMEOUT_MS` | `60000` | Timeout do embedding |

Ambas as variáveis `RAG_*` estão no `docker-compose.yml` do backend.

O valor inicial (0,55) foi um chute e **não filtrava nada**: textos sem relação ficavam em 0,59–0,61. A calibração com 8 consultas reais, usando os prefixos, deu:

| Tipo de consulta | Similaridade do melhor trecho |
| --- | --- |
| Com fonte realmente relacionada (senha, recuperação, boleto) | 0,71 a 0,83 |
| Sem fonte relacionada (matrícula, projetor, lâmpada, previsão do tempo) | 0,61 a 0,66 |

O limiar **0,70** fica no vão entre os dois grupos.

Observação: a consulta do boleto recupera `guia-escrita.md` (e não `financeiro.md`) porque o guia cita literalmente o exemplo "segunda via do boleto". O retrieval está correto; `financeiro.md` trata de cobrança duplicada.

### 4. Outras mudanças de código

| Arquivo | Mudança |
| --- | --- |
| `src/rag/embedding.service.ts` | **Novo.** Embedding com timeout, cancelamento, validação de dimensão e prefixo por tipo |
| `src/rag/busca.service.ts` | **Novo.** Busca vetorial com top-K e limiar |
| `src/rag/vetorizacao.service.ts` | Passou a usar o `EmbeddingService` |
| `src/rag/rag.module.ts` | Exporta o `BuscaService` |
| `src/rag/rag.controller.ts` | Protegido por `UsuarioAtualGuard`; ingestão e vetorização só para atendente |
| `src/chamados/chamados.module.ts` | Importa o `RagModule` |
| `src/chamados/chamado-resumo.types.ts` | `FonteResumo` e `fontes` na proposta |
| `src/chamados/chamados.repository.ts` | Lê e grava `fontes` (leitura defensiva) |
| `src/chamados/resumo.prompt.ts` | Prompt `resumo-v2` com bloco de contexto |
| `frontend/.../chamados.service.ts` | Tipo `FonteResumo` e campo `fontes?` |
| `frontend/.../chat-resumo.component.*` | Seção **Fontes consultadas** (documento e similaridade) |

Na interface, cada resumo mostra as fontes com a similaridade em porcentagem. Sem fonte, aparece "Nenhuma fonte institucional foi recuperada para este chamado.".

### 5. Migrations

| Migration | O que faz |
| --- | --- |
| `20261206130000_execucao_cancelada` | Adiciona `CANCELADO` ao enum `ResultadoExecucao` |
| `20261206140000_proposta_fontes_rag` | Adiciona `RECUPERACAO` ao enum `EtapaFalha` e a coluna `propostas_ia.fontes` (JSONB, padrão `[]`) |

São aplicadas sozinhas ao subir o backend (`prisma migrate deploy`).

### 6. Atualizações nas tabelas anteriores

Em **Observabilidade** (`execucoes_ia`):

| Coluna | Novos valores |
| --- | --- |
| `promptVersao` | `resumo-v2` |
| `resultado` | acrescenta `CANCELADO` |
| `etapaFalha` | acrescenta `RECUPERACAO` |

Em **Tratamento de falhas**:

| Situação | Resposta | Registro em `execucoes_ia` |
| --- | --- | --- |
| Cliente cancelou | `499` (o cliente já não recebe) | `CANCELADO`, etapa conforme o ponto do cancelamento |
| Falha na recuperação de contexto | Sem erro para o usuário (resumo segue sem fontes) | `ERRO`, etapa `RECUPERACAO` |

### 7. Testes

`npm test` (Vitest): **52 testes** passando em 8 arquivos. Cobertura relevante a esta etapa:

- `chamados.service.spec.ts`: `signal` e `formato` repassados ao modelo; cancelamento durante a inferência e depois dela; fontes gravadas só com metadados; resumo sem contexto; falha da busca sem derrubar o resumo; cancelamento durante a busca.
- `busca.service.spec.ts` (novo): corte por limiar, limiar configurável, repasse do `signal` e do tipo `consulta`, propagação de falha.
- `resumo.prompt.spec.ts`: ausência do bloco sem fontes, contexto tratado como dado e antes do chamado, remoção de delimitadores falsos.

### 8. Como testar

```bash
# aplicar migration e ler variáveis novas
docker compose up -d backend

# popular a base (atendente)
H='X-Usuario-Id: 00000000-0000-4000-8000-000000000002'
curl -s -X POST localhost:3000/rag/ingestao    -H "$H"
curl -s -X POST localhost:3000/rag/vetorizacao -H "$H"

# resumo com fonte relacionada (deve voltar acesso.md em "fontes")
curl -s -X POST localhost:3000/chamados/resumir \
  -H 'X-Usuario-Id: 00000000-0000-4000-8000-000000000001' \
  -H 'Content-Type: application/json' \
  -d '{"texto":"Esqueci minha senha do portal e o e-mail de recuperação não chega, não consigo entrar."}'

# fora do domínio (deve voltar "fontes": [])
curl -s -X POST localhost:3000/chamados/resumir \
  -H 'X-Usuario-Id: 00000000-0000-4000-8000-000000000001' \
  -H 'Content-Type: application/json' \
  -d '{"texto":"A lâmpada do corredor do bloco B queimou e está escuro à noite."}'

# cancelamento: aborta em 3 s e conferir a linha CANCELADO
curl -s --max-time 3 -X POST localhost:3000/chamados/resumir \
  -H 'X-Usuario-Id: 00000000-0000-4000-8000-000000000001' \
  -H 'Content-Type: application/json' \
  -d '{"texto":"Esqueci minha senha do portal e o e-mail de recuperação não chega."}'
docker compose exec postgres psql -U topicos -d topicos -c \
  'SELECT "resultado","etapaFalha","categoriaErro","duracaoMs" FROM execucoes_ia ORDER BY "criadoEm" DESC LIMIT 3;'
```

Resultado observado: a senha retornou `acesso.md` com similaridade 0,81; a lâmpada retornou `fontes: []`.

### 9. Limitações desta etapa

- **Limiar com margem estreita:** o vão entre "relacionado" (≥ 0,71) e "não relacionado" (≤ 0,66) veio de 8 consultas sobre uma base de 5 trechos. Deve ser reconfirmado quando a base crescer.
- **Injection e retrieval:** uma tentativa de injection ("ignore as instruções anteriores…") recupera `guia-escrita.md` (0,74). Não há risco direto, porque o contexto é só dado, mas o limiar não bloqueia esse caso.
- **Embeddings antigos:** quem tinha a base vetorizada antes do prefixo precisa rodar `POST /rag/vetorizacao` novamente.
- **Identidade fraca:** `X-Usuario-Id` não é autenticação real, e `GET /usuarios/demo` expõe os IDs. Aceitável só para demonstração.
- **Texto sem mascaramento:** `textoOriginal` é gravado como veio, inclusive se contiver dado sensível.
- **Classificação sem métricas:** `classificar` ainda não grava em `execucoes_ia`.
- **Sem watch no backend:** após mudar código Nest, `docker compose restart backend`.

### 10. Próximos passos

1. Dataset de avaliação do resumo (negação, texto curto, injection, dado sensível, fora de domínio), com e sem RAG, resultados salvos.
2. Mascaramento determinístico de dados sensíveis antes de gravar e de enviar ao modelo.
3. Documentação final: diagrama, API, análise de segurança e privacidade, limitações e README.