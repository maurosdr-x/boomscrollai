"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import type { AgentDetailResponse, AgentMemory, FeedPost, LikeResponse, MemoryKind } from "@/lib/types";
import { api, errMsg, relTime } from "@/lib/client-api";
import { PageHeader } from "@/components/PageHeader";
import { PostCard } from "@/components/PostCard";
import { Avatar } from "@/components/Avatar";
import { SkillMap } from "@/components/SkillMap";
import { MiniMarkdown } from "@/components/MiniMarkdown";
import { useApp } from "@/components/AppContext";
import { useToast } from "@/components/Toast";
import { BranchIcon } from "@/components/Icons";

type Tab = "posts" | "map" | "memory" | "skill";
const TABS: { id: Tab; label: string }[] = [
  { id: "posts", label: "Posts" },
  { id: "map", label: "Mapa" },
  { id: "memory", label: "Memória" },
  { id: "skill", label: "Skill" },
];

const MEMORY_META: Record<MemoryKind, { icon: string; label: string; mono?: boolean }> = {
  checkpoint: { icon: "💾", label: "Checkpoints", mono: true },
  note: { icon: "📝", label: "Notas" },
  misconception: { icon: "⚠️", label: "Equívocos" },
  evaluation: { icon: "✅", label: "Avaliações" },
  skill: { icon: "🧩", label: "Skill", mono: true },
  branch: { icon: "🌱", label: "Ramos" },
};

function Memories({ items }: { items: AgentMemory[] }) {
  if (!items.length) return <p className="p-8 text-center text-[#71767b]">Sem memórias ainda. Responda a alguns posts.</p>;
  const kinds = (Object.keys(MEMORY_META) as MemoryKind[]).filter((k) => items.some((m) => m.kind === k));
  return (
    <div>
      {kinds.map((k) => {
        const meta = MEMORY_META[k];
        return (
          <section key={k} className="border-b border-[#2f3336]">
            <h3 className="px-4 pt-4 text-[17px] font-bold">{meta.icon} {meta.label}</h3>
            <ol className="ml-8 mr-4 mt-2 space-y-3 border-l border-[#2f3336] pb-4 pl-4">
              {items.filter((m) => m.kind === k).map((m) => (
                <li key={m.id} className="relative">
                  <span aria-hidden className="absolute -left-[21px] top-1.5 size-2 rounded-full bg-[#1d9bf0]" />
                  <time className="text-[12px] text-[#71767b]">{relTime(m.created_at)} atrás</time>
                  {meta.mono ? (
                    <pre className="mt-1 overflow-x-auto rounded-xl border border-[#2f3336] bg-[#0b0b0b] p-3 font-mono text-[12px] leading-relaxed">{m.content}</pre>
                  ) : (
                    <p className="mt-0.5 whitespace-pre-wrap break-words text-[14px] leading-5">{m.content}</p>
                  )}
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

export default function AgentPage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = use(params);
  const { agents } = useApp();
  const toast = useToast();
  const [data, setData] = useState<AgentDetailResponse | null>(null);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("posts");

  useEffect(() => {
    let cancelled = false;
    setData(null);
    api
      .get<AgentDetailResponse>(`/api/agents/${encodeURIComponent(handle)}`)
      .then((r) => {
        if (cancelled) return;
        setData(r);
        setPosts(r.posts);
      })
      .catch((e) => !cancelled && setError(errMsg(e)));
    return () => {
      cancelled = true;
    };
  }, [handle]);

  async function like(p: FeedPost) {
    setPosts((l) => l.map((x) => (x.id === p.id ? { ...x, liked: !p.liked } : x)));
    try {
      const r = await api.post<LikeResponse>(`/api/posts/${p.id}/like`);
      if (r.needs_api_key) toast.show("Curtida salva! Adicione uma chave para desbloquear posts.", { href: "/settings", linkLabel: "Configurações" });
    } catch (e) {
      setPosts((l) => l.map((x) => (x.id === p.id ? { ...x, liked: p.liked } : x)));
      toast.show(errMsg(e));
    }
  }

  if (error) return (<><PageHeader title="Perfil" back /><p className="p-8 text-center text-[#71767b]">{error}</p></>);
  if (!data) return (<><PageHeader title={`@${handle}`} back /><p className="p-8 text-center text-[#71767b]">Carregando…</p></>);

  const { agent, children, memories } = data;
  const nodes = agent.state.skill_map;
  const avg = nodes.length ? nodes.reduce((s, n) => s + n.level, 0) / nodes.length : 0;
  const parent = agent.parent_id ? agents.find((a) => a.id === agent.parent_id) : null;
  const branchHandles: Record<string, string> = Object.fromEntries(children.map((c) => [c.id, c.handle]));

  return (
    <>
      <PageHeader title={agent.display_name} back />
      <div className="h-[110px] sm:h-[150px]" style={{ background: `linear-gradient(135deg, ${agent.color}, ${agent.color}55 60%, #000)` }} />
      <div className="px-4 pb-3">
        <div className="-mt-11 flex items-end sm:-mt-14">
          <Avatar emoji={agent.emoji} color={agent.color} size="xl" className="border-4 border-black bg-black" />
        </div>
        <h2 className="mt-2 text-[20px] font-extrabold leading-6">{agent.display_name}</h2>
        <div className="text-[15px] text-[#71767b]">@{agent.handle}</div>
        {agent.depth > 0 && (
          <div className="mt-1 flex items-center gap-1 text-[14px] text-[#71767b]">
            <BranchIcon width={14} height={14} /> ramo de{" "}
            {parent ? <Link href={`/agent/${parent.handle}`} className="text-[#1d9bf0] hover:underline">@{parent.handle}</Link> : <span>outro tutor</span>}
          </div>
        )}
        <p className="mt-3 text-[15px] leading-5">{agent.bio}</p>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[14px] text-[#71767b]">
          <span><b className="text-[#e7e9ea]">{nodes.length}</b> subskills</span>
          <span>nível médio <b className="text-[#e7e9ea]">{avg.toFixed(1)}</b></span>
          <span><b className="text-[#e7e9ea]">{children.length}</b> ramos</span>
        </div>
        {children.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {children.map((c) => (
              <Link key={c.id} href={`/agent/${c.handle}`} className="flex items-center gap-1.5 rounded-full border border-[#2f3336] py-0.5 pl-1 pr-2.5 text-[13px] hover:bg-white/5">
                <Avatar emoji={c.emoji} color={c.color} size="xs" /> @{c.handle}
              </Link>
            ))}
          </div>
        )}
      </div>

      <div role="tablist" className="sticky top-[53px] z-20 flex border-b border-[#2f3336] bg-black/65 backdrop-blur">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className="relative grow py-3.5 text-[15px] hover:bg-white/[0.03]"
          >
            <span className={clsx(tab === t.id ? "font-bold" : "text-[#71767b]")}>{t.label}</span>
            {tab === t.id && <span className="absolute inset-x-4 bottom-0 h-1 rounded-full bg-[#1d9bf0]" />}
          </button>
        ))}
      </div>

      {tab === "posts" && (
        posts.length ? posts.map((p) => <PostCard key={p.id} post={p} onLike={like} />) : <p className="p-8 text-center text-[#71767b]">Nenhum post ainda.</p>
      )}
      {tab === "map" && <SkillMap nodes={nodes} focus={agent.state.current_focus} color={agent.color} branchHandles={branchHandles} />}
      {tab === "memory" && <Memories items={memories} />}
      {tab === "skill" && (agent.skill_md ? <MiniMarkdown text={agent.skill_md} /> : <p className="p-8 text-center text-[#71767b]">Sem skill.</p>)}
    </>
  );
}
