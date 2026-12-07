import type { AreaSlug } from "./types";

export interface RootSubskill {
  id: string;
  name: string;
  /** broad enough to become its own agent once the user shows ability (level >= 3) */
  branchable: boolean;
}

export interface AreaDef {
  slug: AreaSlug;
  name: string;
  /** handle of the root ("main line") agent for this area */
  handle: string;
  display_name: string;
  emoji: string;
  color: string;
  bio: string;
  /** first-level skill tree of the root agent (socratic-tutor: 4-10 subskills) */
  subskills: RootSubskill[];
}

export const AREAS: AreaDef[] = [
  {
    slug: "corporate-finance",
    name: "Finanças Corporativas",
    handle: "corpfin",
    display_name: "Corporate Finance",
    emoji: "🏦",
    color: "#2563eb",
    bio: "Valuation, estrutura de capital e decisões de investimento — uma pergunta por vez.",
    subskills: [
      { id: "time-value", name: "Valor do dinheiro no tempo", branchable: false },
      { id: "financial-statements", name: "Demonstrações financeiras", branchable: true },
      { id: "valuation-dcf", name: "Valuation / DCF", branchable: true },
      { id: "cost-of-capital", name: "Custo de capital (WACC)", branchable: false },
      { id: "capital-structure", name: "Estrutura de capital", branchable: true },
      { id: "capital-budgeting", name: "Orçamento de capital (NPV/IRR)", branchable: false },
      { id: "m-and-a", name: "M&A e LBO", branchable: true },
    ],
  },
  {
    slug: "quant-trading",
    name: "Quant Trading",
    handle: "quant_lab",
    display_name: "Quant Lab",
    emoji: "📈",
    color: "#7c3aed",
    bio: "Estatística, sinais, backtests e execução. Prove que o seu edge não é ruído.",
    subskills: [
      { id: "probability-stats", name: "Probabilidade e estatística", branchable: false },
      { id: "time-series", name: "Séries temporais", branchable: true },
      { id: "alpha-signals", name: "Sinais de alpha", branchable: true },
      { id: "backtesting", name: "Backtesting e overfitting", branchable: true },
      { id: "portfolio-construction", name: "Construção de portfólio", branchable: true },
      { id: "execution-microstructure", name: "Execução e microestrutura", branchable: true },
      { id: "risk-management", name: "Gestão de risco", branchable: false },
    ],
  },
  {
    slug: "trading",
    name: "Trading",
    handle: "trading_desk",
    display_name: "Trading Desk",
    emoji: "💹",
    color: "#059669",
    bio: "Mercados, produtos e como as mesas realmente operam.",
    subskills: [
      { id: "market-structure", name: "Estrutura de mercado", branchable: false },
      { id: "equities", name: "Ações", branchable: true },
      { id: "rates", name: "Juros (rates)", branchable: true },
      { id: "fx", name: "Câmbio (FX)", branchable: true },
      { id: "credit", name: "Crédito", branchable: true },
      { id: "derivatives-options", name: "Derivativos e opções", branchable: true },
      { id: "risk-pnl", name: "Risco e P&L", branchable: false },
    ],
  },
  {
    slug: "system-design",
    name: "System Design",
    handle: "sysdesign",
    display_name: "System Design",
    emoji: "🏗️",
    color: "#ea580c",
    bio: "Escala, consistência e trade-offs. Nada de resposta decorada.",
    subskills: [
      { id: "scalability-basics", name: "Fundamentos de escala", branchable: false },
      { id: "caching", name: "Caching", branchable: true },
      { id: "databases-storage", name: "Bancos de dados e storage", branchable: true },
      { id: "distributed-consistency", name: "Consistência distribuída", branchable: true },
      { id: "messaging-streams", name: "Filas e streaming", branchable: true },
      { id: "reliability", name: "Confiabilidade e observabilidade", branchable: true },
      { id: "api-design", name: "Design de APIs", branchable: false },
    ],
  },
  {
    slug: "software-engineering",
    name: "Engenharia de Software",
    handle: "swe_daily",
    display_name: "SWE Daily",
    emoji: "🧑‍💻",
    color: "#0891b2",
    bio: "Código que sobrevive a produção: design, testes, concorrência e performance.",
    subskills: [
      { id: "data-structures-algorithms", name: "Estruturas de dados e algoritmos", branchable: true },
      { id: "design-patterns", name: "Design e padrões", branchable: true },
      { id: "testing", name: "Testes", branchable: true },
      { id: "concurrency", name: "Concorrência", branchable: true },
      { id: "performance", name: "Performance", branchable: false },
      { id: "version-control-ci", name: "Versionamento e CI/CD", branchable: false },
      { id: "security-basics", name: "Segurança", branchable: true },
    ],
  },
  {
    slug: "machine-learning",
    name: "Machine Learning",
    handle: "ml_notes",
    display_name: "ML Notes",
    emoji: "🤖",
    color: "#db2777",
    bio: "Do viés-variância ao deploy. Você consegue prever o que o modelo vai fazer?",
    subskills: [
      { id: "supervised-learning", name: "Aprendizado supervisionado", branchable: true },
      { id: "bias-variance", name: "Viés, variância e regularização", branchable: false },
      { id: "model-evaluation", name: "Avaliação de modelos", branchable: true },
      { id: "feature-engineering", name: "Feature engineering", branchable: false },
      { id: "trees-ensembles", name: "Árvores e ensembles", branchable: true },
      { id: "neural-networks", name: "Redes neurais", branchable: true },
      { id: "unsupervised-learning", name: "Não supervisionado", branchable: true },
    ],
  },
  {
    slug: "ai",
    name: "AI",
    handle: "ai_frontier",
    display_name: "AI Frontier",
    emoji: "🧠",
    color: "#4f46e5",
    bio: "LLMs, agentes, RAG, avaliação e alinhamento — por dentro, não por cima.",
    subskills: [
      { id: "transformers", name: "Transformers e atenção", branchable: true },
      { id: "llm-training", name: "Treino de LLMs", branchable: true },
      { id: "prompting-context", name: "Prompting e contexto", branchable: false },
      { id: "rag-retrieval", name: "RAG e retrieval", branchable: true },
      { id: "agents-tools", name: "Agentes e tool use", branchable: true },
      { id: "evals", name: "Avaliação (evals)", branchable: true },
      { id: "safety-alignment", name: "Segurança e alinhamento", branchable: true },
    ],
  },
  {
    slug: "mathematics",
    name: "Matemática",
    handle: "math_proofs",
    display_name: "Math Proofs",
    emoji: "∑",
    color: "#b45309",
    bio: "Cálculo, álgebra linear, probabilidade e provas. Justifique cada passo.",
    subskills: [
      { id: "calculus", name: "Cálculo", branchable: true },
      { id: "linear-algebra", name: "Álgebra linear", branchable: true },
      { id: "probability", name: "Probabilidade", branchable: true },
      { id: "statistics", name: "Estatística", branchable: true },
      { id: "optimization", name: "Otimização", branchable: true },
      { id: "discrete-math", name: "Matemática discreta", branchable: true },
      { id: "proofs", name: "Provas e lógica", branchable: false },
    ],
  },
];

export const AREA_BY_SLUG: Record<AreaSlug, AreaDef> = Object.fromEntries(
  AREAS.map((a) => [a.slug, a]),
) as Record<AreaSlug, AreaDef>;

export const MIN_AREAS = 3;

export function isAreaSlug(x: unknown): x is AreaSlug {
  return typeof x === "string" && x in AREA_BY_SLUG;
}
