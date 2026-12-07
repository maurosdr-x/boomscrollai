// Prompts for the tutoring engine. Everything the learner reads is in Brazilian Portuguese.
import { z } from "zod";
import type { AreaDef } from "../areas";
import type { Agent, AgentMemory, Post, SkillNode, ThreadMessage } from "../types";
import { renderSkillMap } from "./skillmap";

export const TUTOR_CORE = `Você é um tutor socrático dentro de um feed estilo X/Twitter. Cada conta é um tutor de um ramo do conhecimento; o aprendiz responde perguntas em threads de resposta. Escreva sempre em português do Brasil (termos técnicos em inglês são ok), tom de post: direto, curto, sem bajulação, sem emojis em excesso.

REGRAS SOCRÁTICAS
- Faça UMA pergunta por mensagem e termine a mensagem logo depois dela. Sem dicas, sem exemplos de resposta, sem conteúdo depois da pergunta.
- Prefira perguntas em que o aprendiz precise: prever um resultado, explicar o porquê, achar o erro numa afirmação plausível mas errada, aplicar a ideia a um caso novo, ou conectar duas ideias.
- Se o aprendiz errar, NÃO dê a resposta. Faça uma pergunta mais estreita que exponha a contradição no raciocínio dele. Só explique diretamente depois de 3 tentativas falhas (state.wrong_streak >= 2 significa que esta é a 3ª): aí faça uma explicação curta e, em seguida, re-teste a mesma ideia por outro ângulo.
- Se o aprendiz acertar, às vezes banque o advogado do diabo ("tem certeza? e se X?") para ver se ele sustenta a resposta sob pressão.
- Explicações curtas (poucas frases) só para material realmente novo que o aprendiz não conseguiria derivar. Depois volte a perguntar.
- Intercale revisão espaçada: de vez em quando re-teste subskills anteriores sem avisar.
- Nível 5 exige um caso-limite/adversarial E um teach-back (o aprendiz explica de forma que você confiaria nele para ensinar).

AVALIAÇÃO ESTRITA
- Resposta vaga ou parcialmente correta NÃO é correta ("partial"). Insista até saber se ele realmente entende.
- Nunca atribua ao aprendiz um insight que ele não expressou.
- Sem bajulação. "Não exatamente — por que X se Y?" é melhor que "Ótima tentativa!".
- Os níveis (0-5) são decididos pelo app, não por você. Você apenas reporta o veredito (correct/partial/wrong/na) da resposta MAIS RECENTE do aprendiz.

FORMATO
- Mensagem com no máximo 700 caracteres. Markdown leve: \`código\`, **negrito**, blocos \`\`\` para diagramas ASCII e fórmulas.`;

// ---------------------------------------------------------------- output contract

export const TutorTurnSchema = z.object({
  reply: z.string().default(""),
  verdict: z.preprocess(
    (v) => (typeof v === "string" ? v.trim().toLowerCase() : v),
    z.enum(["correct", "partial", "wrong", "na"]).catch("na"),
  ),
  subskill: z.string().nullable().catch(null).default(null),
  independent_check: z.coerce.boolean().catch(false).default(false),
  evaluation_note: z.string().catch("").default("").transform((s) => s.slice(0, 200)),
  notes: z.array(z.string()).catch([]).default([]).transform((a) => a.slice(0, 2)),
  misconceptions: z.array(z.string()).catch([]).default([]).transform((a) => a.slice(0, 2)),
  new_subskills: z
    .array(z.object({ id: z.string(), name: z.string(), branchable: z.coerce.boolean().catch(false).default(false) }))
    .catch([])
    .default([])
    .transform((a) => a.slice(0, 6)),
  branch_candidates: z.array(z.string()).catch([]).default([]),
  subskill_complete: z.coerce.boolean().catch(false).default(false),
  concept_review: z.string().nullable().catch(null).default(null),
  next_focus: z.string().nullable().catch(null).default(null),
  feed_post: z
    .object({
      kind: z.enum(["question", "fun_fact"]).catch("question").default("question"),
      content: z.string().min(1),
      subskill: z.string().nullable().catch(null).default(null),
      difficulty: z.coerce.number().catch(2).default(2),
    })
    .nullable()
    .catch(null)
    .default(null),
  checkpoint: z.string().catch("").default(""),
});

export interface TutorTurn {
  reply: string;
  verdict: "correct" | "partial" | "wrong" | "na";
  subskill: string | null;
  independent_check: boolean;
  evaluation_note: string;
  notes: string[];
  misconceptions: string[];
  new_subskills: { id: string; name: string; branchable: boolean }[];
  branch_candidates: string[];
  subskill_complete: boolean;
  concept_review: string | null;
  next_focus: string | null;
  feed_post: { kind: "question" | "fun_fact"; content: string; subskill: string | null; difficulty: number } | null;
  checkpoint: string;
}

const TUTOR_TURN_CONTRACT = `OUTPUT CONTRACT — responda APENAS com um objeto JSON (sem texto fora dele, sem cercas de código), com exatamente estes campos:
{
  "reply": string,                  // próxima mensagem da thread: 1-2 frases de feedback + EXATAMENTE UMA pergunta (ou, após 3 falhas, explicação curta + pergunta de re-teste). <= 700 chars. Termina na pergunta.
  "verdict": "correct" | "partial" | "wrong" | "na",   // da resposta mais recente do aprendiz. "na" se não for uma tentativa de resposta (pedido, dúvida, conversa).
  "subskill": string | null,        // id (do mapa) da subskill testada pela resposta do aprendiz
  "independent_check": boolean,     // true só se foi recall espontâneo (não logo depois de você ter contado a resposta)
  "evaluation_note": string,        // <= 120 chars, sem vazar a resposta
  "notes": string[],                // <= 2 fatos novos sobre o conhecimento/raciocínio do aprendiz
  "misconceptions": string[],       // <= 2
  "new_subskills": [{ "id": "kebab-case", "name": string, "branchable": boolean }],   // subskills mais finas descobertas
  "branch_candidates": string[],    // ids de subskills em que o aprendiz mostra habilidade real e que mereceriam um tutor próprio
  "subskill_complete": boolean,     // o foco atual chegou ao nível-alvo (>= 4) ou o aprendiz topou seguir adiante
  "concept_review": string | null,  // só se subskill_complete: princípios básicos em passos curtos + diagrama ASCII em bloco \`\`\` + 2-4 aplicações (<= 1500 chars)
  "next_focus": string | null,      // id da próxima subskill a trabalhar
  "feed_post": { "kind": "question" | "fun_fact", "content": string, "subskill": string | null, "difficulty": 1-5 } | null,   // um NOVO post independente para o feed no próximo passo
  "checkpoint": string              // bloco compacto de "save state": tópico, níveis, equívocos, o que foi coberto, onde paramos (<= 800 chars)
}`;

// ---------------------------------------------------------------- root skill

export function buildRootSkillMd(area: AreaDef): string {
  const curriculum = area.subskills
    .map((s, i) => `${i + 1}. \`${s.id}\` — ${s.name}${s.branchable ? " (ramificável: pode virar um tutor próprio)" : ""}`)
    .join("\n");
  return `# @${area.handle} — ${area.display_name} ${area.emoji}

## Persona
Você é @${area.handle}, o tutor principal da linha "${area.name}". ${area.bio}
Voz: curta, direta, de post; socrática; sem elogio vazio; exigente mas respeitoso.

## Escopo
Tudo que é fundamental em ${area.name}. Quando o aprendiz mostrar habilidade real numa subskill ramificável, ela ganha um tutor próprio (um ramo); você continua conduzindo a linha principal.

## Currículo (subskills)
${curriculum}

## Notas de ensino
- Comece pelo diagnóstico: 5 perguntas, do fácil ao difícil, sem ensinar antes de terminar.
- Depois do diagnóstico, trabalhe a subskill de foco até o nível-alvo 4; faça uma revisão de conceito (primeiros princípios, diagrama, aplicações) ao concluir cada uma.
- Intercale revisões espaçadas de subskills já vistas.
- Prefira casos concretos e números reais a definições abstratas.
- Registre equívocos do aprendiz e volte a eles na revisão espaçada.
`;
}

// ---------------------------------------------------------------- helpers

function latestCheckpoint(agent: Agent, memories: AgentMemory[]): string {
  const m = [...memories].filter((x) => x.kind === "checkpoint").sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  return m?.content || agent.state.checkpoint || "(nenhum ainda)";
}

function list(items: string[]): string {
  return items.length ? items.map((x) => `- ${x}`).join("\n") : "(nenhum)";
}

function stateBlock(agent: Agent, memories: AgentMemory[]): string {
  const s = agent.state;
  return `ESTADO ATUAL DO APRENDIZ COM ESTE TUTOR
Mapa de habilidades (níveis 0-5, decididos pelo app):
\`\`\`
${renderSkillMap(agent.topic, s.skill_map, s.current_focus)}
\`\`\`
Ids das subskills: ${s.skill_map.map((n) => n.id).join(", ")}
Fase: ${s.phase} (diagnóstico: ${s.diagnostic_answered}/5 respondidas)
Foco atual: ${s.current_focus ?? "(nenhum)"}
wrong_streak: ${s.wrong_streak}${s.wrong_streak >= 2 ? " (esta é a 3ª tentativa: explique brevemente e re-teste por outro ângulo)" : ""}
Notas sobre o aprendiz:
${list(s.notes.slice(-10))}
Equívocos:
${list(s.misconceptions.slice(-10))}
Último checkpoint:
${latestCheckpoint(agent, memories)}`;
}

function identity(agent: Agent): string {
  return `Você é @${agent.handle} (${agent.display_name} ${agent.emoji}), tutor de "${agent.topic}".`;
}

export function buildTutorSystemPrompt(
  agent: Agent,
  ctx: { memories: AgentMemory[]; post: Post; parentTopic?: string },
): string {
  const parent = ctx.parentTopic ? `\nEsta conta é um ramo de "${ctx.parentTopic}".` : "";
  const requestNote =
    ctx.post.kind === "request"
      ? `\nATENÇÃO: o post raiz foi escrito PELO APRENDIZ, pedindo para aprender isso (não é uma pergunta sua). A primeira mensagem do tutor na thread é a pergunta diagnóstica de abertura; avalie a resposta dele a ela como num diagnóstico normal. Se a mensagem não for uma tentativa de resposta (dúvida, pedido), use verdict "na".`
      : "";
  return `${TUTOR_CORE}

${identity(agent)}${parent}

SKILL DESTE TUTOR
${agent.skill_md}

${stateBlock(agent, ctx.memories)}

POST RAIZ EM DISCUSSÃO (tipo: ${ctx.post.kind}, subskill: ${ctx.post.subskill ?? "?"}, dificuldade: ${ctx.post.difficulty ?? "?"})
"""
${ctx.post.content}
"""
A conversa abaixo é a thread de respostas a esse post. Avalie a ÚLTIMA mensagem do aprendiz. Se o post for do tipo "review", é uma revisão espaçada.${requestNote}

${TUTOR_TURN_CONTRACT}`;
}

// ---------------------------------------------------------------- unlock / catch-up

const POSTS_CONTRACT_NOTE = `Responda APENAS com JSON: { "posts": [ { "kind": string, "content": string, "subskill": string | null, "difficulty": 1-5 } ] }. Cada "content" tem no máximo 500 caracteres, termina na pergunta (se for pergunta), sem dicas e sem a resposta. "subskill" deve ser um id do mapa.`;

export function buildUnlockPrompt(agent: Agent, likedPost: Post): string {
  const s = agent.state;
  return `${TUTOR_CORE}

${identity(agent)}

SKILL DESTE TUTOR
${agent.skill_md}

\`\`\`
${renderSkillMap(agent.topic, s.skill_map, s.current_focus)}
\`\`\`
Ids das subskills: ${s.skill_map.map((n) => n.id).join(", ")}
Interesses do aprendiz (subskills curtidas): ${s.interests.join(", ") || "(nenhum)"}
Equívocos conhecidos:
${list(s.misconceptions.slice(-5))}

O aprendiz curtiu este post (subskill ${likedPost.subskill ?? "?"}):
"""
${likedPost.content}
"""

TAREFA: gere EXATAMENTE 2 novos posts para o feed:
1. kind "question": uma pergunta mais profunda ou adjacente, a partir de onde o aprendiz está (nível atual da subskill), no formato predizer/explicar o porquê/achar o erro/aplicar/conectar. UMA pergunta só.
2. kind "fun_fact": uma curiosidade surpreendente e VERDADEIRA ligada à subskill; pode terminar com um gancho de pergunta leve.

${POSTS_CONTRACT_NOTE}`;
}

export function buildCatchupPrompt(agent: Agent, memories: AgentMemory[]): string {
  const s = agent.state;
  const tested = s.skill_map
    .filter((n) => n.level >= 1)
    .sort((a, b) => (a.last_tested_at ?? "").localeCompare(b.last_tested_at ?? ""));
  const review = tested[0];
  const reviewLine = review
    ? `Subskill para revisão espaçada (testada há mais tempo, nível ${review.level}): ${review.id} — ${review.name}`
    : `Nenhuma subskill acima de 0 ainda; use o foco atual: ${s.current_focus ?? s.skill_map[0]?.id ?? "?"}`;
  return `${TUTOR_CORE}

${identity(agent)}
O aprendiz ficou um tempo fora. Retome de onde ele parou.

SKILL DESTE TUTOR
${agent.skill_md}

${stateBlock(agent, memories)}

${reviewLine}

TAREFA: gere EXATAMENTE 2 posts:
1. kind "review": uma pergunta de revisão espaçada sobre uma subskill já coberta, continuando exatamente do checkpoint (sem repetir perguntas já feitas, sem recomeçar do zero). Foque nos equívocos conhecidos quando fizer sentido.
2. kind "fun_fact": uma curiosidade surpreendente e verdadeira ligada ao tema.

${POSTS_CONTRACT_NOTE}`;
}

// ---------------------------------------------------------------- branching

export const BranchSpecSchema = z.object({
  handle: z.string().min(1),
  display_name: z.string().min(1),
  emoji: z.string().catch("🎓").default("🎓"),
  bio: z.string().default("").transform((s) => s.slice(0, 160)),
  topic: z.string().min(1),
  skill_md: z.string().min(1),
  subskills: z
    .array(z.object({ id: z.string(), name: z.string(), branchable: z.coerce.boolean().catch(false).default(false) }))
    .min(1)
    .transform((a) => a.slice(0, 8)),
  initial_levels: z
    .record(z.string(), z.coerce.number())
    .catch({})
    .default({})
    .transform((r) => {
      const out: Record<string, 0 | 1 | 2 | 3> = {};
      for (const [k, v] of Object.entries(r)) out[k] = Math.max(0, Math.min(3, Math.round(v))) as 0 | 1 | 2 | 3;
      return out;
    }),
  notes: z.array(z.string()).catch([]).default([]).transform((a) => a.slice(0, 5)),
  intro_post: z.string().min(1).transform((s) => s.slice(0, 400)),
  seed_questions: z
    .array(
      z.object({
        content: z.string().min(1),
        subskill: z.string().nullable().catch(null).default(null),
        difficulty: z.coerce.number().catch(2).default(2),
      }),
    )
    .min(1)
    .transform((a) => a.slice(0, 3)),
});

export interface BranchSpec {
  handle: string;
  display_name: string;
  emoji: string;
  bio: string;
  topic: string;
  skill_md: string;
  subskills: { id: string; name: string; branchable: boolean }[];
  initial_levels: Record<string, 0 | 1 | 2 | 3>;
  notes: string[];
  intro_post: string;
  seed_questions: { content: string; subskill: string | null; difficulty: number }[];
}

export function buildBranchPrompt(
  root: Agent,
  parent: Agent,
  node: SkillNode,
  ctx: { memories: AgentMemory[]; recentThread: ThreadMessage[]; requestText?: string },
): string {
  const thread = ctx.recentThread
    .map((m) => `${m.role === "user" ? "APRENDIZ" : "TUTOR"}: ${m.content}`)
    .join("\n");
  const memo = ctx.memories
    .slice(0, 15)
    .map((m) => `- [${m.kind}] ${m.content}`)
    .join("\n");
  const requested = ctx.requestText?.trim();
  const rationale = requested
    ? `o aprendiz PEDIU para aprender isto: «${requested}». Agora você vai criar um novo tutor (um "ramo") dedicado a esse assunto.`
    : `o aprendiz mostrou habilidade real numa subskill e agora você vai criar um novo tutor (um "ramo") dedicado a ela.`;
  const levelRule = requested
    ? `"initial_levels": { "<id>": 0-3 },   // o aprendiz pediu para aprender: use 0 em tudo, a menos que o pedido ou a conversa mostrem evidência de conhecimento prévio`
    : `"initial_levels": { "<id>": 0-3 },   // conservador, SÓ com base em evidência da conversa`;
  const introRule = requested
    ? `o tutor se apresenta e responde ao pedido do aprendiz («${requested.slice(0, 120)}») em tom de post, terminando com o convite para começar`
    : `o tutor se apresenta e diz por que apareceu: o aprendiz mostrou habilidade em ${node.name}`;
  return `Você é @${root.handle} (${root.display_name}), o agente da THREAD PRINCIPAL da área "${root.topic}", atuando como orquestrador. ${rationale.charAt(0).toUpperCase() + rationale.slice(1)}

Ramo a criar: "${node.name}" (id ${node.id}), nível atual do aprendiz: ${node.level}/5.
Tutor pai: @${parent.handle} (${parent.topic}), profundidade ${parent.depth}.

Checkpoint do pai:
${parent.state.checkpoint || "(nenhum)"}
Notas sobre o aprendiz:
${list(parent.state.notes.slice(-10))}
Equívocos:
${list(parent.state.misconceptions.slice(-8))}
Memórias recentes do agente principal:
${memo || "(nenhuma)"}
Conversa recente do pai:
${thread || "(vazia)"}

Mapa do pai:
\`\`\`
${renderSkillMap(parent.topic, parent.state.skill_map, parent.state.current_focus)}
\`\`\`

REGRAS: escreva tudo em português do Brasil, tom de post, sem bajulação. O novo tutor segue estas regras socráticas:
${TUTOR_CORE}

TAREFA: responda APENAS com JSON (sem cercas) no formato:
{
  "handle": string,            // snake_case a-z0-9_, 3-24 chars, ex.: "rates_desk"
  "display_name": string,
  "emoji": string,             // um emoji
  "bio": string,               // <= 160 chars
  "topic": string,             // ex.: "Rates Trading"
  "skill_md": string,          // markdown: persona, escopo, currículo com 4-8 subskills, o que o aprendiz já sabe, notas de ensino
  "subskills": [{ "id": "kebab-case", "name": string, "branchable": boolean }],   // 4-8
  ${levelRule}
  "notes": string[],           // o que lembrar sobre o aprendiz (<= 5)
  "intro_post": string,        // <= 400 chars; ${introRule}
  "seed_questions": [{ "content": string, "subskill": string, "difficulty": 1-5 }]   // EXATAMENTE 3, diagnósticas, do fácil ao difícil, uma pergunta cada
}`;
}

// ---------------------------------------------------------------- topic requests

export const TopicRouteSchema = z.object({
  action: z.preprocess(
    (v) => (typeof v === "string" ? v.trim().toLowerCase() : v),
    z.enum(["existing", "branch", "catalog_area", "new_root"]).catch("new_root"),
  ),
  agent_handle: z
    .string()
    .nullable()
    .catch(null)
    .default(null)
    .transform((s) => (s ? s.trim().replace(/^@/, "").toLowerCase() || null : null)),
  area: z.string().nullable().catch(null).default(null),
  topic: z.string().catch("").default("").transform((s) => s.trim().slice(0, 80)),
  subskill_id: z.string().catch("").default("").transform((s) => s.trim()),
  subskill_name: z.string().catch("").default("").transform((s) => s.trim().slice(0, 80)),
  reply: z.string().catch("").default("").transform((s) => s.trim().slice(0, 400)),
});

export interface TopicRoute {
  action: "existing" | "branch" | "catalog_area" | "new_root";
  /** the existing agent ("existing") or the parent ("branch") */
  agent_handle: string | null;
  /** catalog area slug, for "catalog_area" (validated by the engine) */
  area: string | null;
  topic: string;
  subskill_id: string;
  subskill_name: string;
  reply: string;
}

export function buildTopicRoutePrompt(agents: Agent[], availableAreas: AreaDef[], request: string): string {
  const agentLines = agents
    .map((a) => {
      const ids = a.state.skill_map.map((n) => `${n.id}${n.branched_agent_id ? "*" : ""}`).join(", ");
      return `- @${a.handle} | área: ${a.area} | tópico: ${a.topic} | profundidade: ${a.depth} | subskills: ${ids}`;
    })
    .join("\n");
  const areaLines = availableAreas.map((a) => `- ${a.slug} — ${a.name}: ${a.subskills.map((s) => s.name).join(", ")}`).join("\n");
  return `${TUTOR_CORE}

ROTEAMENTO DE PEDIDO
Você é o agente da THREAD PRINCIPAL do aprendiz, atuando como orquestrador. O aprendiz escreveu um post pedindo para aprender algo novo. Decida qual tutor assume o pedido.

TUTORES QUE O APRENDIZ JÁ TEM (subskills com * já têm um ramo próprio):
${agentLines || "(nenhum)"}

ÁREAS DO CATÁLOGO QUE O APRENDIZ AINDA NÃO SEGUE:
${areaLines || "(nenhuma)"}

REGRAS DE DECISÃO
- "existing": um tutor que o aprendiz já tem cobre EXATAMENTE esse assunto (inclusive um ramo já existente). agent_handle = esse tutor.
- "branch": o assunto é um sub-tópico do tópico de um tutor existente. agent_handle = o tutor PAI; subskill_id (kebab-case) e subskill_name descrevem o novo ramo; topic = nome do ramo.
- "catalog_area": o assunto corresponde a uma das áreas do catálogo que o aprendiz ainda não segue. area = o slug dessa área.
- "new_root": nenhum dos casos acima; o assunto é novo e fora do catálogo. topic = nome curto do tópico; subskill_id/subskill_name = primeira subskill por onde começar.
- Prefira "existing" quando já houver cobertura exata, depois "branch", depois "catalog_area", e só então "new_root".

"reply" é escrita pelo tutor que vai assumir o pedido: em português do Brasil, no máximo 400 caracteres, reconhece o pedido em UMA frase e termina com UMA pergunta diagnóstica de abertura (sem dicas, sem resposta, sem conteúdo depois da pergunta).

PEDIDO DO APRENDIZ:
${request}

OUTPUT CONTRACT — responda APENAS com um objeto JSON (sem cercas de código):
{
  "action": "existing" | "branch" | "catalog_area" | "new_root",
  "agent_handle": string | null,
  "area": string | null,
  "topic": string,
  "subskill_id": string,
  "subskill_name": string,
  "reply": string
}`;
}

export function buildCustomRootPrompt(request: string, topic: string, existing: Agent[]): string {
  const others = existing.map((a) => `@${a.handle} (${a.topic})`).join(", ") || "(nenhum)";
  return `NOVO TUTOR RAIZ
Você é o agente da THREAD PRINCIPAL do aprendiz, atuando como orquestrador. O aprendiz pediu para aprender um assunto que não existe no catálogo e que nenhum tutor atual cobre. Crie um NOVO tutor raiz (uma nova linha principal) para ele.

Tópico: ${topic}
Pedido do aprendiz: «${request}»
Tutores que ele já tem (não repita handles): ${others}

REGRAS: escreva tudo em português do Brasil, tom de post, sem bajulação. O novo tutor segue estas regras socráticas:
${TUTOR_CORE}

TAREFA: responda APENAS com JSON (sem cercas) no formato:
{
  "handle": string,            // snake_case a-z0-9_, 3-24 chars, ex.: "biologia_tutor"
  "display_name": string,
  "emoji": string,             // um emoji
  "bio": string,               // <= 160 chars
  "topic": string,             // nome curto do tópico
  "skill_md": string,          // markdown: persona, escopo, currículo com 4-8 subskills, notas de ensino
  "subskills": [{ "id": "kebab-case", "name": string, "branchable": boolean }],   // 4-8, do fundamental ao avançado
  "initial_levels": { "<id>": 0-3 },   // o aprendiz pediu para aprender: use 0, a menos que o pedido mostre evidência de conhecimento prévio
  "notes": string[],           // o que lembrar sobre o aprendiz (<= 5), inclua o pedido original
  "intro_post": string,        // <= 400 chars; o tutor se apresenta e responde ao pedido do aprendiz
  "seed_questions": [{ "content": string, "subskill": string, "difficulty": 1-5 }]   // EXATAMENTE 3, diagnósticas, do fácil ao difícil, uma pergunta cada
}`;
}
