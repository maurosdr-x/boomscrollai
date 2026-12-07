import { describe, expect, it } from "vitest";
import {
  addSubskills,
  applyEvaluation,
  branchReadyNodes,
  initialState,
  mergeNotes,
  overallPercent,
  renderSkillMap,
  type EvaluationInput,
} from "./skillmap";
import type { AgentState, Level } from "../types";

const subs = [
  { id: "a", name: "Alpha", branchable: true },
  { id: "b", name: "Beta", branchable: false },
];
const teaching = (level: Level = 0, evidence = 0): AgentState => {
  const s = initialState(subs);
  s.phase = "teaching";
  s.skill_map[0].level = level;
  s.skill_map[0].evidence = evidence;
  return s;
};
const ev = (o: Partial<EvaluationInput>): EvaluationInput => ({
  verdict: "correct",
  subskill: "a",
  independent: true,
  difficulty: 2,
  isReview: false,
  inDiagnostic: false,
  ...o,
});

describe("initialState", () => {
  it("starts in diagnostic with focus on the first subskill", () => {
    const s = initialState(subs, { b: 2 });
    expect(s.phase).toBe("diagnostic");
    expect(s.current_focus).toBe("a");
    expect(s.skill_map[1].level).toBe(2);
    expect(s.checkpoint).toBe("");
    expect(s.wrong_streak).toBe(0);
  });
});

describe("applyEvaluation", () => {
  it("ignores unknown subskill and na", () => {
    const s = teaching(1);
    expect(applyEvaluation(s, ev({ subskill: "zzz" })).leveledUp).toBe(false);
    const r = applyEvaluation(s, ev({ verdict: "na" }));
    expect(r.state.skill_map[0].level).toBe(1);
  });
  it("diagnostic: correct easy -> 2, hard -> 3, partial -> 1, counts answers, switches phase after 5", () => {
    let s = initialState(subs);
    let r = applyEvaluation(s, ev({ difficulty: 1, inDiagnostic: true }));
    expect(r.state.skill_map[0].level).toBe(2);
    r = applyEvaluation(initialState(subs), ev({ difficulty: 4 }));
    expect(r.state.skill_map[0].level).toBe(3);
    r = applyEvaluation(initialState(subs), ev({ verdict: "partial" }));
    expect(r.state.skill_map[0].level).toBe(1);
    r = applyEvaluation(initialState(subs), ev({ verdict: "wrong" }));
    expect(r.state.skill_map[0].level).toBe(0);
    s = initialState(subs);
    for (let i = 0; i < 5; i++) {
      expect(s.phase).toBe("diagnostic");
      s = applyEvaluation(s, ev({ verdict: "wrong" })).state;
    }
    expect(s.phase).toBe("teaching");
    expect(s.diagnostic_answered).toBe(5);
  });
  it("diagnostic never lowers a level", () => {
    const s = initialState(subs);
    s.skill_map[0].level = 3;
    expect(applyEvaluation(s, ev({ difficulty: 1 })).state.skill_map[0].level).toBe(3);
  });
  it("teaching: needs 2 independent correct answers to level up", () => {
    const r1 = applyEvaluation(teaching(2), ev({}));
    expect(r1.state.skill_map[0].level).toBe(2);
    expect(r1.state.skill_map[0].evidence).toBe(1);
    expect(r1.leveledUp).toBe(false);
    const r2 = applyEvaluation(r1.state, ev({}));
    expect(r2.state.skill_map[0].level).toBe(3);
    expect(r2.state.skill_map[0].evidence).toBe(0);
    expect(r2.leveledUp).toBe(true);
    expect(r2.before).toBe(2);
    expect(r2.after).toBe(3);
  });
  it("teaching: 4 -> 5 needs 3 and level caps at 5", () => {
    let s = teaching(4);
    s = applyEvaluation(s, ev({})).state;
    s = applyEvaluation(s, ev({})).state;
    expect(s.skill_map[0].level).toBe(4);
    s = applyEvaluation(s, ev({})).state;
    expect(s.skill_map[0].level).toBe(5);
    s = applyEvaluation(s, ev({})).state;
    s = applyEvaluation(s, ev({})).state;
    s = applyEvaluation(s, ev({})).state;
    expect(s.skill_map[0].level).toBe(5);
  });
  it("correct but not independent gives no evidence; partial gives nothing", () => {
    const r = applyEvaluation(teaching(2, 1), ev({ independent: false }));
    expect(r.state.skill_map[0].evidence).toBe(1);
    expect(applyEvaluation(teaching(2, 1), ev({ verdict: "partial" })).state.skill_map[0].evidence).toBe(1);
  });
  it("wrong resets evidence and increments streak; correct/partial resets streak", () => {
    const r = applyEvaluation(teaching(2, 1), ev({ verdict: "wrong" }));
    expect(r.state.skill_map[0].evidence).toBe(0);
    expect(r.state.wrong_streak).toBe(1);
    expect(r.state.skill_map[0].level).toBe(2);
    expect(applyEvaluation(r.state, ev({ verdict: "partial" })).state.wrong_streak).toBe(0);
    expect(applyEvaluation(r.state, ev({ independent: false })).state.wrong_streak).toBe(0);
  });
  it("failed review lowers level, but not below 0", () => {
    expect(applyEvaluation(teaching(3), ev({ verdict: "wrong", isReview: true })).state.skill_map[0].level).toBe(2);
    expect(applyEvaluation(teaching(0), ev({ verdict: "wrong", isReview: true })).state.skill_map[0].level).toBe(0);
  });
  it("sets last_tested_at and does not mutate input", () => {
    const s = teaching(1);
    const now = new Date("2026-01-01T00:00:00Z");
    const r = applyEvaluation(s, ev({}), now);
    expect(r.state.skill_map[0].last_tested_at).toBe(now.toISOString());
    expect(s.skill_map[0].last_tested_at).toBeNull();
  });
});

describe("addSubskills / mergeNotes", () => {
  it("dedupes and caps at 12", () => {
    const s = initialState(subs);
    const many = Array.from({ length: 20 }, (_, i) => ({ id: `n${i}`, name: `N${i}`, branchable: false }));
    const r = addSubskills(s, [{ id: "a", name: "dup", branchable: false }, ...many]);
    expect(r.skill_map).toHaveLength(12);
    expect(r.skill_map.filter((n) => n.id === "a")).toHaveLength(1);
  });
  it("dedupes notes, caps and keeps newest", () => {
    let s = initialState(subs);
    s = mergeNotes(s, ["x", "y", "x"], ["m"]);
    expect(s.notes).toEqual(["y", "x"]);
    const lots = Array.from({ length: 40 }, (_, i) => `note${i}`);
    s = mergeNotes(s, lots, Array.from({ length: 30 }, (_, i) => `m${i}`));
    expect(s.notes).toHaveLength(30);
    expect(s.notes[29]).toBe("note39");
    expect(s.misconceptions).toHaveLength(20);
    expect(s.misconceptions[19]).toBe("m29");
  });
});

describe("rendering", () => {
  it("renders bars, focus and independent markers", () => {
    const s = teaching(3);
    s.skill_map[1].level = 4;
    const out = renderSkillMap("Topico", s.skill_map, "a");
    expect(out).toContain("Alpha");
    expect(out).toContain("[██████░░░░] 3/5  <- foco");
    expect(out).toContain("[████████░░] 4/5  * independente");
    expect(out).toContain("geral:");
    expect(out).toContain("---");
  });
  it("overallPercent", () => {
    const s = teaching(5);
    expect(overallPercent(s.skill_map)).toBe(50);
    expect(overallPercent([])).toBe(0);
  });
});

describe("branchReadyNodes", () => {
  const st = () => {
    const s = teaching(3);
    s.skill_map[1].level = 4; // not branchable
    return s;
  };
  it("requires candidate or level>=4, branchable, level>=3, not branched", () => {
    expect(branchReadyNodes(st(), ["a"], 0, 0).map((n) => n.id)).toEqual(["a"]);
    expect(branchReadyNodes(st(), [], 0, 0)).toEqual([]);
    const s = st();
    s.skill_map[0].level = 4;
    expect(branchReadyNodes(s, [], 0, 0).map((n) => n.id)).toEqual(["a"]);
    s.skill_map[0].branched_agent_id = "x";
    expect(branchReadyNodes(s, ["a"], 0, 0)).toEqual([]);
  });
  it("respects depth and child limits", () => {
    expect(branchReadyNodes(st(), ["a"], 2, 0)).toEqual([]);
    expect(branchReadyNodes(st(), ["a"], 1, 4)).toEqual([]);
    const s = teaching(4);
    s.skill_map[1].branchable = true;
    s.skill_map[1].level = 4;
    expect(branchReadyNodes(s, [], 0, 3)).toHaveLength(1);
    expect(branchReadyNodes(s, [], 0, 2)).toHaveLength(2);
  });
});
