import { describe, expect, it } from "vitest";
import { TopicRouteSchema } from "./prompts";

describe("TopicRouteSchema", () => {
  it("parses a complete route", () => {
    const r = TopicRouteSchema.parse({
      action: "branch",
      agent_handle: "@Trading_Desk",
      area: null,
      topic: "Opções exóticas",
      subskill_id: "opcoes-exoticas",
      subskill_name: "Opções exóticas",
      reply: "Boa! O que é uma opção barreira?",
    });
    expect(r.action).toBe("branch");
    expect(r.agent_handle).toBe("trading_desk");
    expect(r.subskill_id).toBe("opcoes-exoticas");
  });

  it("is lenient with missing and malformed fields", () => {
    const r = TopicRouteSchema.parse({ action: "  EXISTING ", agent_handle: 42, area: 7, topic: null, reply: undefined });
    expect(r.action).toBe("existing");
    expect(r.agent_handle).toBeNull();
    expect(r.area).toBeNull();
    expect(r.topic).toBe("");
    expect(r.reply).toBe("");
  });

  it("falls back to new_root for an unknown action", () => {
    expect(TopicRouteSchema.parse({ action: "banana" }).action).toBe("new_root");
    expect(TopicRouteSchema.parse({}).action).toBe("new_root");
  });

  it("truncates long fields", () => {
    const r = TopicRouteSchema.parse({ action: "new_root", reply: "x".repeat(900), topic: "t".repeat(300) });
    expect(r.reply.length).toBe(400);
    expect(r.topic.length).toBe(80);
  });
});
