"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Agent, AgentsResponse, MeResponse } from "@/lib/types";
import { api } from "@/lib/client-api";

interface AppCtx {
  me: MeResponse | null;
  agents: Agent[];
  agentsLoaded: boolean;
  refreshAgents: () => Promise<void>;
  /** reloads /api/me (followed areas) and the agents list */
  refresh: () => Promise<void>;
  setMe: (m: MeResponse) => void;
}

const Ctx = createContext<AppCtx>({ me: null, agents: [], agentsLoaded: false, refreshAgents: async () => {}, refresh: async () => {}, setMe: () => {} });
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [agentsLoaded, setLoaded] = useState(false);

  const refreshAgents = useCallback(async () => {
    try {
      const r = await api.get<AgentsResponse>("/api/agents");
      setAgents(r.agents);
    } catch {
      /* ignore */
    } finally {
      setLoaded(true);
    }
  }, []);

  const refresh = useCallback(async () => {
    await Promise.all([
      api.get<MeResponse>("/api/me").then(setMe).catch(() => {}),
      refreshAgents(),
    ]);
  }, [refreshAgents]);

  useEffect(() => {
    api.get<MeResponse>("/api/me").then(setMe).catch(() => {});
    void refreshAgents();
  }, [refreshAgents]);

  const value = useMemo(() => ({ me, agents, agentsLoaded, refreshAgents, refresh, setMe }), [me, agents, agentsLoaded, refreshAgents, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function agentProgress(a: Agent): number {
  const m = a.state?.skill_map ?? [];
  if (!m.length) return 0;
  return m.reduce((s, n) => s + n.level, 0) / m.length / 5;
}

export interface AgentTreeNode {
  agent: Agent;
  children: AgentTreeNode[];
}

export function buildTree(agents: Agent[]): AgentTreeNode[] {
  const byParent = new Map<string | null, Agent[]>();
  const ids = new Set(agents.map((a) => a.id));
  for (const a of agents) {
    const key = a.parent_id && ids.has(a.parent_id) ? a.parent_id : null;
    byParent.set(key, [...(byParent.get(key) ?? []), a]);
  }
  const make = (a: Agent): AgentTreeNode => ({ agent: a, children: (byParent.get(a.id) ?? []).map(make) });
  return (byParent.get(null) ?? []).map(make);
}

export function flattenTree(nodes: AgentTreeNode[], depth = 0): { agent: Agent; indent: number }[] {
  return nodes.flatMap((n) => [{ agent: n.agent, indent: depth }, ...flattenTree(n.children, depth + 1)]);
}
