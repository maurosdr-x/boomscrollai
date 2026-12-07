// Pure skill-map logic (no IO). Levels are earned by code, never decided by the LLM.
import type { AgentState, Level, SkillNode, Verdict } from "../types";

export interface SubskillSeed {
  id: string;
  name: string;
  branchable: boolean;
}

export interface EvaluationInput {
  verdict: Verdict;
  subskill: string | null;
  independent: boolean;
  difficulty: number | null;
  isReview: boolean;
  inDiagnostic: boolean;
}

export interface EvaluationResult {
  state: AgentState;
  before: Level | null;
  after: Level | null;
  leveledUp: boolean;
}

export const MAX_NODES = 12;
export const MAX_NOTES = 30;
export const MAX_MISCONCEPTIONS = 20;
export const DIAGNOSTIC_QUESTIONS = 5;
export const MAX_CHILDREN = 4;
export const MAX_DEPTH = 2;

function clampLevel(n: number): Level {
  return Math.max(0, Math.min(5, Math.round(n))) as Level;
}

export function initialState(subskills: SubskillSeed[], initialLevels?: Record<string, Level>): AgentState {
  const skill_map: SkillNode[] = subskills.slice(0, MAX_NODES).map((s) => ({
    id: s.id,
    name: s.name,
    level: clampLevel(initialLevels?.[s.id] ?? 0),
    evidence: 0,
    branchable: s.branchable,
    branched_agent_id: null,
    last_tested_at: null,
  }));
  return {
    skill_map,
    current_focus: skill_map[0]?.id ?? null,
    phase: "diagnostic",
    diagnostic_answered: 0,
    wrong_streak: 0,
    notes: [],
    misconceptions: [],
    interests: [],
    checkpoint: "",
  };
}

export function applyEvaluation(
  state: AgentState,
  input: EvaluationInput,
  now: Date = new Date(),
): EvaluationResult {
  const next: AgentState = { ...state, skill_map: state.skill_map.map((n) => ({ ...n })) };
  const inDiagnostic = input.inDiagnostic || state.phase === "diagnostic";
  const node = input.subskill ? next.skill_map.find((n) => n.id === input.subskill) : undefined;

  // The diagnostic counter advances on every answered diagnostic question, even if ungradable.
  if (state.phase === "diagnostic") {
    next.diagnostic_answered = state.diagnostic_answered + 1;
    if (next.diagnostic_answered >= DIAGNOSTIC_QUESTIONS) next.phase = "teaching";
  }

  if (!node || input.verdict === "na") {
    return { state: next, before: node?.level ?? null, after: node?.level ?? null, leveledUp: false };
  }

  const before = node.level;
  node.last_tested_at = now.toISOString();

  if (inDiagnostic) {
    if (input.verdict === "correct") {
      const target = input.difficulty !== null && input.difficulty <= 2 ? 2 : 3;
      node.level = clampLevel(Math.max(node.level, target));
    } else if (input.verdict === "partial") {
      node.level = clampLevel(Math.max(node.level, 1));
    }
    if (node.level !== before) node.evidence = 0;
    if (input.verdict === "wrong") next.wrong_streak = state.wrong_streak + 1;
    else next.wrong_streak = 0;
  } else if (input.verdict === "correct") {
    next.wrong_streak = 0;
    if (input.independent) {
      node.evidence += 1;
      const needed = node.level >= 4 ? 3 : 2;
      if (node.evidence >= needed && node.level < 5) {
        node.level = clampLevel(node.level + 1);
        node.evidence = 0;
      }
    }
  } else if (input.verdict === "partial") {
    next.wrong_streak = 0;
  } else {
    node.evidence = 0;
    next.wrong_streak = state.wrong_streak + 1;
    if (input.isReview && node.level > 0) node.level = clampLevel(node.level - 1);
  }

  return { state: next, before, after: node.level, leveledUp: node.level > before };
}

export function addSubskills(state: AgentState, nodes: SubskillSeed[]): AgentState {
  const map = state.skill_map.map((n) => ({ ...n }));
  const ids = new Set(map.map((n) => n.id));
  for (const n of nodes) {
    if (map.length >= MAX_NODES) break;
    if (!n.id || ids.has(n.id)) continue;
    ids.add(n.id);
    map.push({
      id: n.id,
      name: n.name,
      level: 0,
      evidence: 0,
      branchable: n.branchable,
      branched_agent_id: null,
      last_tested_at: null,
    });
  }
  return { ...state, skill_map: map };
}

function mergeCapped(existing: string[], incoming: string[], cap: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  // newest last; dedupe keeping the newest occurrence
  for (const s of [...existing, ...incoming].map((x) => x.trim()).filter(Boolean).reverse()) {
    const key = s.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out.slice(0, cap).reverse();
}

export function mergeNotes(state: AgentState, notes: string[], misconceptions: string[]): AgentState {
  return {
    ...state,
    notes: mergeCapped(state.notes, notes, MAX_NOTES),
    misconceptions: mergeCapped(state.misconceptions, misconceptions, MAX_MISCONCEPTIONS),
  };
}

export function overallPercent(map: SkillNode[]): number {
  if (map.length === 0) return 0;
  const sum = map.reduce((a, n) => a + n.level, 0);
  return Math.round((sum / (map.length * 5)) * 100);
}

export function bar(level: number, width = 10): string {
  const filled = Math.max(0, Math.min(width, level * 2));
  return "█".repeat(filled) + "░".repeat(width - filled);
}

export function renderSkillMap(topic: string, map: SkillNode[], focusId: string | null): string {
  const pct = overallPercent(map);
  const overallBar = "█".repeat(Math.round(pct / 10)) + "░".repeat(10 - Math.round(pct / 10));
  const nameWidth = Math.max(20, ...map.map((n) => n.name.length)) + 1;
  const sep = "-".repeat(nameWidth + 30);
  const lines = [`Tópico: ${topic}    geral: ${overallBar} ${pct}%`, sep];
  for (const n of map) {
    let line = `${n.name.padEnd(nameWidth)}[${bar(n.level)}] ${n.level}/5`;
    if (n.id === focusId) line += "  <- foco";
    else if (n.level >= 4) line += "  * independente";
    if (n.id === focusId && n.level >= 4) line += "  * independente";
    lines.push(line);
  }
  lines.push(sep);
  return lines.join("\n");
}

export function branchReadyNodes(
  state: AgentState,
  candidates: string[],
  depth: number,
  childCount: number,
): SkillNode[] {
  if (depth >= MAX_DEPTH) return [];
  const slots = MAX_CHILDREN - childCount;
  if (slots <= 0) return [];
  return state.skill_map
    .filter(
      (n) =>
        n.branchable && n.level >= 3 && !n.branched_agent_id && (candidates.includes(n.id) || n.level >= 4),
    )
    .slice(0, slots);
}
