# Mundo Licitações – site e sistemas

Cloudflare Pages (arquivos estáticos + Pages Functions em `functions/`).

| Rota | Quem vê | O que é |
|---|---|---|
| `/` , `/diagnostico`, `/radar`, `/privacidade` | público | vitrine, diagnóstico resumido por CNPJ, captação do Radar |
| `/api/cnpj`, `/api/pncp`, `/api/lead`, `/api/radar/parar` | público | consulta CNPJ (BrasilAPI), editais PNCP, leads com consentimento, descadastro |
| `app.mundolicitacoes.com.br` → `/app/`, `/api/app/*` | equipe (login) | CRM: Meu dia, processos, contratos/comissões, funil, WhatsApp (só leitura), monitoramento, Radar, acessos, reconciliação |
| `cliente.mundolicitacoes.com.br` → `/cliente/`, `/restrito/*`, `/api/cliente/*` | cliente (login) | cada cliente vê só os CNPJs vinculados ao e-mail |

## Login (Cloudflare Access)
`functions/_middleware.js` nega tudo que é restrito até o Access estar configurado (resposta 503) e confere a assinatura do token em toda requisição.

1. Zero Trust → Access → Applications: criar **app** (`app.mundolicitacoes.com.br`, política: e-mails da equipe) e **cliente** (`cliente.mundolicitacoes.com.br`, política: e-mails dos clientes). Login por código no e-mail (One-time PIN).
2. Pages → Custom domains: adicionar `app.` e `cliente.` ao mesmo projeto.
3. Pages → Settings → Variables: `ACCESS_TEAM` (ex.: `mundo.cloudflareaccess.com`), `ACCESS_AUD` (AUD das duas aplicações, separadas por vírgula), `EQUIPE_EMAILS`, `SERVICO_IDS` (Client ID do service token da rotina de importação). Segredo: `CLICKUP_TOKEN`.
4. Bindings KV: `LEADS` (já existente) e `DADOS` (novo).

## Dados
O app não cria processos nem contratos: a rotina diária envia o retrato das origens para `POST /api/app/importar` (`?simular=1` para só ver as pendências). A reconciliação (`functions/_lib/reconcilia.js`) aponta sessão passada marcada apta, processo duplicado em etapas, CNPJ duplicado, empresa sem CNPJ e total de contratos divergente; empresas com pendência ficam fora da área do cliente.

Testes: `node tests/seguranca.test.mjs`.
