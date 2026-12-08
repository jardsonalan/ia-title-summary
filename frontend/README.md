# Frontend do Sistema de Chamados com Resumo por IA local

App Angular (standalone, com signals e rotas protegidas) do sistema de chamados com resumo por IA. Tem login e duas áreas separadas por papel: o **solicitante** abre chamados e acompanha os próprios; o **atendente** revisa a fila de propostas da IA.

O app fala só com a API NestJS (`http://localhost:3000`). Nunca acessa o Ollama nem o PostgreSQL. O contrato da API, o banco e o Docker completo estão no [README do projeto](../README.md).

## Telas e rotas

| Rota | Quem acessa | O que mostra |
| --- | --- | --- |
| `/login` | Visitante (quem já está logado é redirecionado) | E-mail e senha |
| `/solicitante` | Solicitante | Pede o resumo de um chamado e lista os próprios chamados |
| `/atendente` | Atendente | Fila de revisão: confirmar, corrigir ou rejeitar |
| `/` | Autenticado | Redireciona para a área do papel |
| qualquer outra | — | Redireciona para `/` |

Quem tenta abrir a área do outro papel é levado para a própria. Isso é conveniência da interface: quem barra de verdade é o backend (`401` e `403`).

### Área do solicitante

- Cola o texto do chamado e envia (botão ou **Ctrl + Enter**). Há exemplos prontos para preencher o campo.
- Vê título, resumo, até três pontos importantes, se a IA pede revisão humana, o modelo usado e as **fontes consultadas** (documento e similaridade). Sem fonte recuperada, a tela avisa.
- **Cancelar** aborta o `fetch`, e o backend interrompe a inferência. Nenhum chamado é criado.
- Depois do resumo o chamado fica "Aguardando revisão de um atendente". O solicitante não tem botões de revisão.
- O painel **Registros** lista os próprios chamados e se atualiza após cada resumo.

### Área do atendente

- Lista todos os chamados, com filtros **Pendentes**, **Aprovados**, **Rejeitados** e **Todos**, e o botão **Atualizar**.
- Ao abrir um chamado: quem o abriu, texto original, proposta da IA, pontos, fontes consultadas e modelo.
- **Confirmar proposta**, **Corrigir** (título, resumo e pontos, nos mesmos limites da IA) ou **Rejeitar** (motivo opcional, com confirmação na própria tela).
- Se a ação falha, por exemplo com `409` porque outra pessoa revisou antes, a fila é recarregada para mostrar o estado real.

## Como iniciar

### Com Docker

Pela raiz do projeto, o serviço `frontend` sobe junto com o backend, o banco e o Ollama. Veja [Como iniciar](../README.md#como-iniciar) no README principal. A imagem executa `ng serve --host 0.0.0.0 --poll 1000` com a pasta montada, então as mudanças recarregam sozinhas.

### Na máquina

Com a API em `http://localhost:3000` (e o PostgreSQL e o Ollama no ar, como no README principal):

```bash
npm install
npm start
```

Abra **`http://localhost:4200`**. O CORS do backend só aceita essa origem, então `127.0.0.1:4200` não funciona.

Entre com um dos usuários de demonstração (a senha é a `SEED_DEMO_PASSWORD` do `.env` da raiz):

| E-mail | Papel |
| --- | --- |
| `solicitante@exemplo.test` | Solicitante |
| `atendente@exemplo.test` | Atendente |

Para ver os dois papéis ao mesmo tempo, use **duas abas**: a sessão fica no `sessionStorage`, que é separado por aba.

## Autenticação no cliente

| Peça | Função |
| --- | --- |
| `auth/auth.service.ts` | Guarda a sessão (sinais `usuario`, `autenticado`, `papel`), faz `login`, `sair` e `restaurar`, e expõe `requisicao()` |
| `auth/auth.guards.ts` | `autenticadoGuard`, `visitanteGuard`, `papelGuard(papel)` e `inicioGuard` |
| `app.config.ts` | `provideAppInitializer` restaura a sessão antes de o roteador decidir a tela |

- O token JWT fica em `sessionStorage` (`accessToken`) e some ao fechar a aba.
- Ao abrir ou recarregar, `restaurar()` chama `GET /auth/me`: token válido mantém a sessão, inválido volta ao login.
- `requisicao()` é o `fetch` com `Authorization: Bearer <token>`. Se qualquer resposta for `401`, a sessão é encerrada e o app volta ao `/login` com "Sessão expirada".
- O formulário apaga a senha depois de cada tentativa.
- O token só prova a identidade. O papel é decidido pelo backend a cada requisição.

## Estrutura

| Caminho | Função |
| --- | --- |
| `src/app/app.routes.ts` | Rotas e guards, com carregamento sob demanda dos componentes |
| `src/app/app.ts`, `app.html` | Componente raiz, só com o `<router-outlet>` |
| `src/app/shell/` | Barra com nome, papel e **Sair**, mais o `<router-outlet>` das áreas |
| `src/app/auth/` | Serviço de sessão, guards e tela de login |
| `src/app/chamados/chamados.service.ts` | Cliente da API de chamados: `resumir`, `listar`, `confirmar`, `corrigir`, `rejeitar`. Usa `auth.requisicao()` |
| `src/app/chamados/chat-resumo/` | Área do solicitante |
| `src/app/fila-atendimento/` | Área do atendente |
| `src/app/ia/` | Chat com streaming (`/ia/responder-stream`) de uma etapa anterior. **Fora das rotas** e sem token (veja Limitações) |

## Scripts

| Comando | O que faz |
| --- | --- |
| `npm start` | `ng serve` na porta 4200 |
| `npm run build` | Build de produção em `dist/` |
| `npm run watch` | Build contínuo em modo de desenvolvimento |
| `npm test` | `ng test` (Vitest) |

## Limitações

- **Token em `sessionStorage`:** um XSS conseguiria lê-lo. Cookie `httpOnly` seria o próximo passo, e exigiria CORS com credenciais e proteção contra CSRF.
- **Sair não revoga o token:** só o apaga do navegador. Ele continua válido no servidor até expirar.
- **URL da API fixa no código:** `http://localhost:3000` aparece em `auth/auth.service.ts`, `chamados/chamados.service.ts` e `ia/ia-stream.service.ts`. Falta um `environment`.
- **`src/app/ia/` não está nas rotas** e chama `/ia/responder-stream` sem token. Como o backend agora exige login nessa rota, ele daria `401`. Se voltar ao app, precisa usar `auth.requisicao()`.
- **Teste padrão desatualizado:** o único teste, `src/app/app.spec.ts`, é o gerado pelo Angular e espera um `<h1>` no componente raiz, que agora só tem o `<router-outlet>`. Precisa ser ajustado, e não há testes das telas nem dos guards.