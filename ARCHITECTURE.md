# BoomScrollAI — architecture

An X/Twitter-style feed where every "account" is a Socratic tutor agent for a knowledge branch.
The learner picks >= 3 areas, answers questions in threads, and the tutors evaluate, branch and remember.

## Stack

- Next.js 15 (App Router, TypeScript strict, React 19), Tailwind CSS v4 (`@import "tailwindcss"` in globals.css)
- Supabase: Auth (email + password), Postgres with RLS. Schema: `supabase/migrations/20261207232325_init.sql`
- LLM: bring-your-own-key. Providers are plugins (`src/lib/llm/<provider>.ts`) for OpenAI (ChatGPT), Anthropic (Claude), Google (Gemini), all via `fetch` (no SDKs)
- API keys encrypted with a hybrid post-quantum KEM: **X-Wing (ML-KEM-768 + X25519)** from `@noble/post-quantum/hybrid.js` (`ml_kem768_x25519`) → HKDF-SHA256 → AES-256-GCM (node:crypto)

## Data access rule

The browser never queries tables. Pages call our `/api/*` routes with `fetch`. Every route:

```ts
import { route, requireUser, json, readJson, HttpError } from "@/lib/api";
export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { userId, db } = await requireUser(); // db = service-role client
  ...  // ALWAYS .eq("user_id", userId) on every query
  return json<SomeResponse>({...});
});
```

`export const runtime = "nodejs"` on routes that decrypt keys or call LLMs. Next 15: `params` is a Promise.

## Shared contracts (do not change without coordinating)

- `src/lib/types.ts` — domain types + every request/response shape of the API
- `src/lib/areas.ts` — the 8 areas, root agent persona, root skill tree
- `src/lib/llm/types.ts` — `LLMProvider`, `BoundLLM`, `LLMError`
- `src/lib/api.ts` — `requireUser`, `route`, `json`, `readJson`, `HttpError`
- `src/lib/supabase/{server,client}.ts`, `src/middleware.ts`

## Module map and owners

| Path | What |
|---|---|
| `src/lib/crypto/pq.ts` | `encryptSecret(plaintext, aad) / decryptSecret(record, aad)`, server KEM key from `PQ_KEM_SEED` |
| `scripts/gen-pq-keys.ts` | prints a fresh `PQ_KEM_SEED` |
| `src/lib/llm/{openai,anthropic,gemini}.ts` | provider plugins |
| `src/lib/llm/index.ts` | `PROVIDERS`, `getProvider(id)`, `bindLLM(provider, apiKey, model)`, `parseJSONLoose(text)` |
| `src/lib/llm/keys.ts` | `saveUserKey`, `listUserKeys`, `deleteUserKey`, `getUserLLM(db, userId): Promise<BoundLLM \| null>` |
| `src/app/api/{keys,keys/models,me,profile}/route.ts`, `src/app/auth/callback/route.ts` | key/profile routes |
| `src/lib/tutor/seed.ts` | `SEED_QUESTIONS: Record<AreaSlug, SeedQuestion[]>` (5 per area, diagnostic easy→hard) |
| `src/lib/tutor/prompts.ts` | system prompts (Socratic core adapted from the socratic-tutor skill) |
| `src/lib/tutor/skillmap.ts` | strict level rules, ASCII skill map |
| `src/lib/tutor/engine.ts` | onboarding, like/unlock, reply (Socratic step), branching, catch-up, feed queries |
| `src/app/api/{onboarding,feed,feed/catchup,posts/[id]/like,posts/[id]/thread,posts/[id]/reply,agents,agents/[handle],cron/catchup}/route.ts` | tutor routes |
| `src/app/**/page.tsx`, `src/components/**` | UI |

## Core flows

### Onboarding (no LLM needed)
`POST /api/onboarding {areas>=3}` → insert `user_areas`; one **root agent** per area (handle/persona from `areas.ts`,
`depth 0`, `skill_md` from a template, state with the area's skill tree at level 0, phase `diagnostic`);
5 seed questions per area as `question` posts (timestamps interleaved so areas mix in the feed); `profiles.onboarded = true`.

### Like → unlock
`POST /api/posts/:id/like` toggles `liked`. On like (not unlike) and if the user has a key: the post's agent generates
2 new posts (a deeper/adjacent `question` + a `fun_fact`) with `source_post_id` = liked post; the subskill goes into `state.interests`.
Without a key: `{ liked, new_posts: [], needs_api_key: true }`.

### Reply → Socratic thread
`POST /api/posts/:id/reply {content}`: the author agent runs one Socratic step with full context
(skill_md, skill map, notes, misconceptions, latest checkpoint, thread history). The LLM returns a strict JSON `TutorTurn`
(see `prompts.ts`). Code — not the LLM — applies level changes (`skillmap.ts`, strict rules from the skill).
Side effects: memories (`evaluation`, `note`, `misconception`, `checkpoint`), `concept_review` + `progress` posts when a subskill
completes, and **branching**.

### Branching ("each branch of knowledge is a user")
After a reply, for each node in the agent's map with `branchable && level >= 3 && !branched_agent_id` that the LLM listed in
`branch_candidates` (or has `level >= 4`), and while `agent.depth < 2` and the agent has < 4 children:
the **main-thread agent** (the area's root agent, acting as orchestrator) writes the child's persona, `skill_md`, sub-skill tree,
initial levels and memory notes (LLM call), then we insert the child agent (`parent_id`, `depth+1`), its `skill`/`note` memories,
a `branch` memory on the parent, mark `branched_agent_id`, and post a `branch_intro` + 3 seed questions from the child.
The parent keeps teaching the main line. Example: trading → `@rates_desk` and `@fx_desk` while `@trading_desk` continues.

### While you were away (catch-up)
`GET /api/feed` returns `catchup_due = true` when `last_seen_at` is older than `CATCHUP_AFTER_MINUTES` (default 30) and no catch-up
ran since; then it bumps `last_seen_at`. The client calls `POST /api/feed/catchup`: up to 4 most recently active agents each post a
spaced-review question from where the learner stopped (checkpoint) + a fun fact. `GET|POST /api/cron/catchup` (Bearer `CRON_SECRET`)
does the same for every idle user so the timeline fills while they are away.

### New knowledge on request (the "+" button)
`POST /api/topics {content}`: the learner writes their own post. One routing call to the main-thread orchestrator
(`buildTopicRoutePrompt`) picks: `existing` (an agent already covers it), `branch` (sub-topic of an agent → node added to
its map + `spawnBranch` with `requestText`), `catalog_area` (an unfollowed catalog area → `addAreas`) or `new_root`
(off-catalog topic → `spawnCustomRoot`, `area = "custom"`). We store the learner's `request` post (author = learner,
`agent_id` = tutor that took it) with the tutor's opening question as the first thread message, so the normal Socratic
reply loop continues from there. `POST /api/areas {areas}` follows catalog areas after onboarding.

## Encryption of API keys

```
seed (32B, env PQ_KEM_SEED) --X-Wing keygen--> (pk, sk)
encrypt: (kem_ct, ss) = Encaps(pk);  k = HKDF-SHA256(ss, salt = kem_ct[0..32], info = "boomscrollai/api-key/v1|" + aad)
         nonce = random 12B;  ct = AES-256-GCM(k, nonce, apiKey, aad)      aad = `${userId}:${provider}`
store:   { alg: "xwing-hkdf-sha256-aes256gcm/v1", key_id, kem_ct, nonce, ciphertext, key_hint }
decrypt: ss = Decaps(sk, kem_ct) → same k → AES-GCM open (fails if row moved to another user/provider)
```
Plaintext keys exist only in server memory during a request. Never logged, never returned to the browser (only `key_hint`).
