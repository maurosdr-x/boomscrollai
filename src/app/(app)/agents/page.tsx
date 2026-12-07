"use client";
import { PageHeader } from "@/components/PageHeader";
import { AgentTree } from "@/components/AgentRow";
import { buildTree, useApp } from "@/components/AppContext";

export default function AgentsPage() {
  const { agents, agentsLoaded } = useApp();
  return (
    <>
      <PageHeader title="Agentes" />
      <p className="border-b border-[#2f3336] px-4 py-3 text-[14px] text-[#71767b]">
        Cada ramo de conhecimento é um tutor. Domine uma subárea e ela vira uma nova conta.
      </p>
      {!agentsLoaded && <p className="p-8 text-center text-[#71767b]">Carregando…</p>}
      {agentsLoaded && agents.length === 0 && <p className="p-8 text-center text-[#71767b]">Nenhum tutor ainda.</p>}
      <AgentTree nodes={buildTree(agents)} />
    </>
  );
}
