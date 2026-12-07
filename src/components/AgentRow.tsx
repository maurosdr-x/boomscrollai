import Link from "next/link";
import type { Agent } from "@/lib/types";
import { Avatar } from "./Avatar";
import { ProgressBar } from "./ProgressBar";
import { BranchIcon } from "./Icons";
import { agentProgress, type AgentTreeNode } from "./AppContext";

export function AgentTree({ nodes, depth = 0 }: { nodes: AgentTreeNode[]; depth?: number }) {
  return (
    <ul className={depth > 0 ? "ml-6 border-l border-[#2f3336]" : ""}>
      {nodes.map((n) => (
        <li key={n.agent.id}>
          <AgentRow agent={n.agent} />
          {n.children.length > 0 && <AgentTree nodes={n.children} depth={depth + 1} />}
        </li>
      ))}
    </ul>
  );
}

function AgentRow({ agent: a }: { agent: Agent }) {
  const map = a.state?.skill_map ?? [];
  const avg = map.length ? map.reduce((s, n) => s + n.level, 0) / map.length : 0;
  return (
    <Link href={`/agent/${a.handle}`} className="flex items-start gap-3 border-b border-[#2f3336] px-4 py-3 hover:bg-white/[0.03]">
      <Avatar emoji={a.emoji} color={a.color} size="lg" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-bold">{a.display_name}</span>
          {a.depth > 0 && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-[#1d9bf0]/15 px-1.5 text-[11px] font-bold text-[#1d9bf0]">
              <BranchIcon width={11} height={11} /> ramo
            </span>
          )}
        </div>
        <div className="text-[13px] text-[#71767b]">@{a.handle} · {a.topic}</div>
        <p className="mt-1 line-clamp-2 text-[14px] leading-5 text-[#c7cbcd]">{a.bio}</p>
        <div className="mt-2 flex items-center gap-3">
          <div className="flex-1"><ProgressBar value={agentProgress(a)} color={a.color} label={`Progresso de @${a.handle}`} /></div>
          <span className="text-[12px] text-[#71767b]">nível {avg.toFixed(1)}/5</span>
        </div>
      </div>
    </Link>
  );
}
