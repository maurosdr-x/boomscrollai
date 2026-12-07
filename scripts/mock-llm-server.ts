/**
 * Deterministic OpenAI-compatible mock for local development and E2E tests — no tokens spent.
 *
 *   npx tsx scripts/mock-llm-server.ts            # listens on :4010
 *   OPENAI_BASE_URL=http://127.0.0.1:4010/v1 npm run dev
 *
 * Then save any string starting with "sk-" as the OpenAI key in Settings.
 * Learner messages control the verdict: containing "errado" → wrong, "parcial" → partial, otherwise correct.
 * Topic requests: "opç" → branch under a trading agent, "matem" → catalog area mathematics, else a new custom root.
 * Include "RAMO" in an answer to make the tutor flag the current subskill as a branch candidate.
 */
import { createServer } from "node:http";

const PORT = Number(process.env.MOCK_LLM_PORT ?? 4010);

type Msg = { role: string; content: string };

function tutorTurn(system: string, messages: Msg[]) {
  const last = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const subskill = /subskill: ([a-z0-9-]+)/.exec(system)?.[1] ?? null;
  const lower = last.toLowerCase();
  const verdict = lower.includes("errado") ? "wrong" : lower.includes("parcial") ? "partial" : "correct";
  return {
    reply:
      verdict === "correct"
        ? `Certo. Agora: e se o cenário se inverter — o que muda no seu raciocínio sobre ${subskill}?`
        : `Não exatamente. Se isso fosse verdade, o que aconteceria no caso-limite de ${subskill}?`,
    verdict,
    subskill,
    independent_check: true,
    evaluation_note: `mock: ${verdict}`,
    notes: verdict === "correct" ? [`Raciocina bem sobre ${subskill}`] : [],
    misconceptions: verdict === "wrong" ? [`Confunde o sinal em ${subskill}`] : [],
    new_subskills: [],
    branch_candidates: last.includes("RAMO") && subskill ? [subskill] : [],
    subskill_complete: false,
    concept_review: null,
    next_focus: subskill,
    feed_post: { kind: "question", content: `Pergunta desbloqueada sobre ${subskill}: por que isso importa?`, subskill, difficulty: 3 },
    checkpoint: `Tópico: mock. Última subskill: ${subskill}. Veredito: ${verdict}.`,
  };
}

function branchSpec(system: string) {
  const m = /Ramo a criar: "(.*?)" \(id ([a-z0-9-]+)\)/.exec(system);
  const name = m?.[1] ?? "Ramo";
  const id = m?.[2] ?? "ramo";
  return {
    handle: `${id.replace(/-/g, "_")}_desk`,
    display_name: `${name} Desk`,
    emoji: "🌱",
    bio: `Tutor do ramo ${name}.`,
    topic: name,
    skill_md: `# ${name}\n\n## Persona\nTutor socrático de ${name}.\n\n## Currículo\n1. basics\n2. pricing\n3. risk\n4. strategies`,
    subskills: [
      { id: "basics", name: "Fundamentos", branchable: false },
      { id: "pricing", name: "Precificação", branchable: true },
      { id: "risk", name: "Risco", branchable: true },
      { id: "strategies", name: "Estratégias", branchable: true },
    ],
    initial_levels: { basics: 2 },
    notes: [`Mostrou habilidade em ${name}`],
    intro_post: `Oi! Sou o tutor de ${name}. Apareci porque você mostrou habilidade real nisso. Bora aprofundar?`,
    seed_questions: [
      { content: `(${name}) Pergunta diagnóstica fácil?`, subskill: "basics", difficulty: 1 },
      { content: `(${name}) Pergunta diagnóstica média?`, subskill: "pricing", difficulty: 3 },
      { content: `(${name}) Pergunta diagnóstica difícil?`, subskill: "risk", difficulty: 5 },
    ],
  };
}

function posts(system: string, catchup: boolean) {
  const ids = /Ids das subskills: (.*)/.exec(system)?.[1]?.split(", ") ?? [];
  const sub = ids[0] ?? null;
  return {
    posts: [
      catchup
        ? { kind: "review", content: `Revisão: lembra de ${sub}? O que acontece se dobrarmos o input?`, subskill: sub, difficulty: 2 }
        : { kind: "question", content: `Desbloqueado: aplique ${sub} a um caso novo — o que muda?`, subskill: sub, difficulty: 3 },
      { kind: "fun_fact", content: `Curiosidade (mock) sobre ${sub}: isso surgiu antes do que você imagina. Chuta quando?`, subskill: sub, difficulty: 1 },
    ],
  };
}

function topicRoute(system: string) {
  const request = /PEDIDO DO APRENDIZ:\n([\s\S]*?)\n\nOUTPUT CONTRACT/.exec(system)?.[1]?.trim() ?? "";
  const lower = request.toLowerCase();
  const question = (t: string) => `Anotado: ${t}. Pra começar: o que você já sabe sobre isso?`;
  if (lower.includes("opç")) {
    const lines = [...system.matchAll(/^- @([a-z0-9_]+) \| área: ([a-z-]+) \| tópico: (.*?) \|/gm)];
    const pick = lines.find((m) => /trad/i.test(m[2]) || /trad/i.test(m[3])) ?? lines[0];
    return {
      action: "branch",
      agent_handle: pick?.[1] ?? null,
      area: null,
      topic: "Opções exóticas",
      subskill_id: "opcoes-exoticas",
      subskill_name: "Opções exóticas",
      reply: question("opções exóticas"),
    };
  }
  if (lower.includes("matem")) {
    return {
      action: "catalog_area",
      agent_handle: null,
      area: "mathematics",
      topic: "Matemática",
      subskill_id: "calculus",
      subskill_name: "Cálculo",
      reply: question("matemática"),
    };
  }
  const topic = request.slice(0, 40);
  return {
    action: "new_root",
    agent_handle: null,
    area: null,
    topic,
    subskill_id: "fundamentos",
    subskill_name: "Fundamentos",
    reply: question(topic),
  };
}

function customRootSpec(system: string) {
  const topic = /^Tópico: (.*)$/m.exec(system)?.[1]?.trim() || "Novo tema";
  const word =
    topic
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .find((w) => w.length >= 3) ?? "novo";
  return {
    handle: `${word}_tutor`,
    display_name: `${topic.slice(0, 30)} Tutor`,
    emoji: "🔬",
    bio: `Tutor socrático de ${topic}.`,
    topic,
    skill_md: `# ${topic}\n\n## Persona\nTutor socrático de ${topic}.\n\n## Currículo\n1. fundamentos\n2. conceitos\n3. aplicações\n4. casos-limite`,
    subskills: [
      { id: "fundamentos", name: "Fundamentos", branchable: false },
      { id: "conceitos", name: "Conceitos centrais", branchable: true },
      { id: "aplicacoes", name: "Aplicações", branchable: true },
      { id: "casos-limite", name: "Casos-limite", branchable: true },
    ],
    initial_levels: {},
    notes: [`Pediu para aprender ${topic}`],
    intro_post: `Oi! Sou o tutor de ${topic}. Você pediu para aprender isso, então vamos começar do zero.`,
    seed_questions: [
      { content: `(${topic}) Pergunta diagnóstica fácil?`, subskill: "fundamentos", difficulty: 1 },
      { content: `(${topic}) Pergunta diagnóstica média?`, subskill: "conceitos", difficulty: 3 },
      { content: `(${topic}) Pergunta diagnóstica difícil?`, subskill: "casos-limite", difficulty: 5 },
    ],
  };
}

function respond(system: string, messages: Msg[]) {
  if (system.includes("ROTEAMENTO DE PEDIDO")) return topicRoute(system);
  if (system.includes("NOVO TUTOR RAIZ")) return customRootSpec(system);
  if (system.includes("orquestrador")) return branchSpec(system);
  if (system.includes("OUTPUT CONTRACT")) return tutorTurn(system, messages);
  if (system.includes("ficou um tempo fora")) return posts(system, true);
  return posts(system, false);
}

createServer((req, res) => {
  const send = (status: number, body: unknown) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };
  if (!req.headers.authorization?.startsWith("Bearer sk-")) return send(401, { error: { message: "Invalid API key" } });
  if (req.method === "GET" && req.url?.endsWith("/models")) {
    return send(200, { data: [{ id: "gpt-mock-1" }, { id: "gpt-mock-mini" }] });
  }
  if (req.method === "POST" && req.url?.endsWith("/chat/completions")) {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = JSON.parse(raw) as { messages: Msg[] };
      const system = body.messages.find((m) => m.role === "system")?.content ?? "";
      const rest = body.messages.filter((m) => m.role !== "system");
      const out = respond(system, rest);
      send(200, { choices: [{ message: { role: "assistant", content: JSON.stringify(out) } }] });
    });
    return;
  }
  send(404, { error: { message: "not found" } });
}).listen(PORT, "127.0.0.1", () => console.log(`mock LLM listening on http://127.0.0.1:${PORT}/v1`));
