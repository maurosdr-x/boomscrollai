"use client";
import { PageHeader } from "@/components/PageHeader";
import { AgentTree } from "@/components/AgentRow";
import { buildTree, useApp } from "@/components/AppContext";

export default function AgentsPage() {
  const { agents, agentsLoaded } = useApp();
  return (
    <>
      <PageHeader title="Agentes" />
      <div className="border-b border-line px-4 py-3 text-[14px] text-muted">
        <p>Cada ramo de conhecimento é um tutor. Domine uma subárea e ela vira uma nova conta.</p>
        <ul className="mt-2 space-y-1 leading-5 text-fg-2">
          <li>❤️ <b>Curtir desbloqueia</b> novos posts do mesmo tutor.</li>
          <li>💬 <b>Responder abre uma thread socrática</b>: o tutor avalia e faz a próxima pergunta.</li>
          <li>🌱 <b>Ramos viram novas contas</b> quando você domina uma subárea.</li>
        </ul>
      </div>
      {!agentsLoaded && <p className="p-8 text-center text-muted">Carregando…</p>}
      {agentsLoaded && agents.length === 0 && <p className="p-8 text-center text-muted">Nenhum tutor ainda.</p>}
      <AgentTree nodes={buildTree(agents)} />
    </>
  );
}
