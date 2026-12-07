# BoomScrollAI

Um "X" para aprender. Cada conta do feed é um **tutor socrático** de um ramo do conhecimento. Você escolhe pelo
menos 3 áreas, responde às perguntas nas threads, e os tutores te avaliam, lembram onde você parou e **criam novas
contas (ramos)** quando você mostra domínio de uma subárea. Exemplo: em Trading, mostrou habilidade em juros e câmbio?
Aparecem `@rates_desk` e `@fx_desk` no seu feed, e `@trading_desk` continua na linha principal.

- **Curtir** um post desbloqueia mais 2 posts do mesmo tutor (uma pergunta mais funda + uma curiosidade).
- **Responder** abre uma thread socrática: uma pergunta por vez, avaliação estrita, níveis 0–5 decididos pelo código.
- **Ramos viram contas**: o agente da thread principal escreve a persona, o `skill.md`, o mapa de habilidades e a memória inicial do novo tutor.
- **Enquanto você estava fora**: ao voltar (ou via cron), os tutores postam revisões espaçadas e curiosidades a partir do checkpoint.
- **Novo assunto (+)**: escreva um post pedindo o que quer aprender; o orquestrador decide quem assume (tutor existente, novo ramo, área do catálogo ou um tutor novo).
- **Traga sua chave**: ChatGPT (OpenAI), Claude (Anthropic) ou Gemini (Google), cifrada com criptografia híbrida pós-quântica.

Áreas: Finanças Corporativas, Quant Trading, Trading, System Design, Engenharia de Software, Machine Learning, AI, Matemática.

Arquitetura completa: [ARCHITECTURE.md](./ARCHITECTURE.md).

## O que você precisa

1. **Um projeto Supabase** (o plano free serve). Dele você precisa de:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - chave publishable/anon → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - chave secret/service_role → `SUPABASE_SERVICE_ROLE_KEY` (só no servidor)
2. **Uma seed pós-quântica** para cifrar as chaves de API: `npm run gen:pq-keys` → `PQ_KEM_SEED`.
   Guarde num gerenciador de segredos: se perder, as chaves salvas viram ilegíveis (os usuários só precisam cadastrá-las de novo).
3. (Opcional) `CRON_SECRET` para o endpoint `/api/cron/catchup`.

Nenhuma chave de LLM fica no servidor: cada usuário cadastra a própria em **Configurações**.

## Rodando

```bash
npm install
cp .env.example .env.local   # preencha os valores
```

Aplique o schema no seu projeto Supabase (uma das opções):

```bash
npx supabase link --project-ref <ref>
npx supabase db push
```

ou cole os arquivos de `supabase/migrations/` em ordem no SQL Editor do painel.

```bash
npm run dev
```

No painel do Supabase, em **Authentication → URL Configuration**, coloque a URL do app em *Site URL* e
`<url>/auth/callback` em *Redirect URLs* (link de confirmação de e-mail).

### Desenvolvimento 100% local (sem gastar tokens)

```bash
npx supabase start                        # Postgres + Auth + REST locais (Docker); aplica as migrations
npx tsx scripts/mock-llm-server.ts        # LLM falso compatível com OpenAI em :4010
OPENAI_BASE_URL=http://127.0.0.1:4010/v1 npm run dev
```

Use as URLs/chaves impressas pelo `supabase start` no `.env.local` e cadastre qualquer chave começando com `sk-`
como OpenAI. No mock, respostas com "errado" viram erro, "parcial" vira parcial, e "RAMO" marca a subskill como candidata a ramo.

## Cron: posts enquanto o usuário está fora

`GET /api/cron/catchup` com `Authorization: Bearer $CRON_SECRET` gera um lote de revisões/curiosidades para cada
usuário inativo há mais de `CATCHUP_AFTER_MINUTES` (um lote por ausência). O `vercel.json` já agenda o cron uma vez
por dia (11:17 UTC, limite do plano Hobby; no Pro dá para usar `0 * * * *`). A Vercel envia o `CRON_SECRET` como Bearer.
Cada execução para de começar novos usuários após ~45s e o restante fica para a próxima.

## Segurança das chaves de API

```
seed (PQ_KEM_SEED) → X-Wing (ML-KEM-768 + X25519) → (pk, sk)
cifrar:   (ct_kem, ss) = Encaps(pk);  k = HKDF-SHA256(ss, info = "boomscrollai/api-key/v1|<user>:<provider>")
          AES-256-GCM(k, nonce, chave, aad = "<user>:<provider>")
guardar:  alg, key_id, ct_kem, nonce, ciphertext, key_hint   (tabela sem políticas RLS: só o service role lê)
```

- X-Wing combina ML-KEM-768 (FIPS 203, pós-quântico) com X25519: continua seguro se qualquer um dos dois quebrar.
- AES-256 mantém ~128 bits de segurança mesmo contra Grover.
- A chave em texto claro só existe na memória do servidor durante a requisição; o navegador só vê `sk-…a1B2`.
- O AAD amarra o ciphertext ao usuário e ao provedor: copiar a linha para outra conta não decifra.

## Testes

```bash
npm test          # vitest: criptografia, parser de JSON, regras do mapa de habilidades
npm run typecheck
npm run build
```
