import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { parseJSONLoose } from "./index";

describe("parseJSONLoose", () => {
  it("parses plain JSON", () => {
    expect(parseJSONLoose('{"a":1}')).toEqual({ a: 1 });
  });
  it("parses fenced JSON", () => {
    expect(parseJSONLoose('```json\n{"a": 1}\n```')).toEqual({ a: 1 });
    expect(parseJSONLoose('Here:\n```\n{"a": 2}\n```\nbye')).toEqual({ a: 2 });
  });
  it("parses prose-wrapped JSON", () => {
    expect(parseJSONLoose('Sure! {"a": {"b": [1,2]}} hope it helps')).toEqual({ a: { b: [1, 2] } });
  });
  it("handles braces inside strings", () => {
    expect(parseJSONLoose('x {"t": "a } b { c", "n": {"k": 1}} y')).toEqual({ t: "a } b { c", n: { k: 1 } });
  });
  it("throws on invalid", () => {
    expect(() => parseJSONLoose("no json here")).toThrow(/parse JSON/);
    expect(() => parseJSONLoose("{broken")).toThrow();
  });
});

describe("normalizeMessages", () => {
  it("prepends a user turn, merges same-role turns and ends on user", async () => {
    const { normalizeMessages } = await import("./index");
    const out = normalizeMessages([
      { role: "assistant", content: "post" },
      { role: "user", content: "a" },
      { role: "user", content: "b" },
      { role: "assistant", content: "q" },
    ]);
    expect(out.map((m) => m.role)).toEqual(["user", "assistant", "user", "assistant", "user"]);
    expect(out[2].content).toBe("a\n\nb");
  });
  it("handles an empty conversation", async () => {
    const { normalizeMessages } = await import("./index");
    expect(normalizeMessages([]).map((m) => m.role)).toEqual(["user"]);
  });
});
