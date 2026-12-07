"use client";
import { use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import type {
  AgentSummary,
  Evaluation,
  FeedPost,
  LikeResponse,
  ReplyResponse,
  SkillNode,
  ThreadMessage,
  ThreadResponse,
  Verdict,
  Agent,
} from "@/lib/types";
import { ApiClientError, api, errMsg, relTime } from "@/lib/client-api";
import { PageHeader } from "@/components/PageHeader";
import { PostCard } from "@/components/PostCard";
import { Avatar } from "@/components/Avatar";
import { RichText } from "@/components/RichText";
import { SkillMap } from "@/components/SkillMap";
import { ChevronIcon, BranchIcon } from "@/components/Icons";
import { useToast } from "@/components/Toast";
import { useApp } from "@/components/AppContext";

const MAX = 2000;

const VERDICT: Record<Verdict, { label: string; cls: string }> = {
  correct: { label: "✓ Correto", cls: "bg-[#00ba7c]/15 text-[#00ba7c]" },
  partial: { label: "≈ Parcial", cls: "bg-[#ffd400]/15 text-[#ffd400]" },
  wrong: { label: "✗ Errado", cls: "bg-[#f91880]/15 text-[#f91880]" },
  na: { label: "—", cls: "bg-white/10 text-[#71767b]" },
};

function EvalChip({ ev }: { ev: Evaluation }) {
  const v = VERDICT[ev.verdict] ?? VERDICT.na;
  const changed = ev.level_before != null && ev.level_after != null && ev.level_before !== ev.level_after;
  return (
    <div className="mt-2 rounded-xl border border-[#2f3336] p-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className={clsx("rounded-full px-2.5 py-0.5 text-[13px] font-bold", v.cls)}>{v.label}</span>
        {changed && (
          <span className="text-[13px] text-[#71767b]">
            nível {ev.level_before} → <b className={ev.level_after! > ev.level_before! ? "text-[#00ba7c]" : "text-[#f91880]"}>{ev.level_after}</b>
          </span>
        )}
        {ev.subskill && <span className="rounded-full border border-[#2f3336] px-2 py-0.5 text-[12px] text-[#71767b]">{ev.subskill}</span>}
      </div>
      {ev.note && <p className="mt-1.5 text-[13px] leading-5 text-[#71767b]">{ev.note}</p>}
    </div>
  );
}

function Typing({ agent }: { agent: AgentSummary }) {
  return (
    <div className="flex gap-3 border-b border-[#2f3336] px-4 py-3" aria-live="polite">
      <Avatar emoji={agent.emoji} color={agent.color} size="md" />
      <div className="flex items-center gap-2 text-[14px] text-[#71767b]">
        <span className="flex gap-1" aria-hidden>
          {[0, 1, 2].map((i) => (
            <span key={i} className="typing-dot size-1.5 rounded-full bg-[#71767b]" style={{ animationDelay: `${i * 0.15}s` }} />
          ))}
        </span>
        @{agent.handle} está pensando…
      </div>
    </div>
  );
}

function Message({ m, agent, userHandle, userName }: { m: ThreadMessage; agent: AgentSummary; userHandle: string; userName: string }) {
  const isAgent = m.role === "agent";
  return (
    <div className="flex gap-3 border-b border-[#2f3336] px-4 py-3">
      {isAgent ? (
        <Avatar emoji={agent.emoji} color={agent.color} size="md" />
      ) : (
        <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#2f3336] text-[18px]">🧑</span>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-1 text-[15px] leading-5">
          <span className="font-bold">{isAgent ? agent.display_name : userName}</span>
          <span className="text-[#71767b]">@{isAgent ? agent.handle : userHandle}</span>
          <span className="text-[#71767b]">· {relTime(m.created_at)}</span>
        </div>
        <RichText text={m.content} className="mt-1 break-words text-[15px] leading-5" />
        {isAgent && m.evaluation && <EvalChip ev={m.evaluation} />}
      </div>
    </div>
  );
}

export default function ThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const toast = useToast();
  const { me, refreshAgents } = useApp();
  const [post, setPost] = useState<FeedPost | null>(null);
  const [agent, setAgent] = useState<Agent | null>(null);
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [skillMap, setSkillMap] = useState<SkillNode[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [spawned, setSpawned] = useState<AgentSummary[]>([]);
  const [reviewPost, setReviewPost] = useState<FeedPost | null>(null);
  const [noKey, setNoKey] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get<ThreadResponse>(`/api/posts/${id}/thread`)
      .then((r) => {
        if (cancelled) return;
        setPost(r.post);
        setAgent(r.agent);
        setMessages(r.messages);
      })
      .catch((e) => !cancelled && setError(e instanceof ApiClientError && e.status === 404 ? "Post não encontrado." : errMsg(e)));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const like = useCallback(
    async (p: FeedPost) => {
      setPost((x) => (x ? { ...x, liked: !p.liked } : x));
      try {
        const r = await api.post<LikeResponse>(`/api/posts/${p.id}/like`);
        setPost((x) => (x ? { ...x, liked: r.liked } : x));
        if (r.needs_api_key) toast.show("Curtida salva! Adicione uma chave para desbloquear posts.", { href: "/settings", linkLabel: "Configurações" });
        else if (r.new_posts.length) toast.show(`🔓 ${r.new_posts.length} novos posts desbloqueados no feed.`, { href: "/home", linkLabel: "Ver" });
      } catch (e) {
        setPost((x) => (x ? { ...x, liked: p.liked } : x));
        toast.show(errMsg(e));
      }
    },
    [toast],
  );

  async function send() {
    const content = text.trim();
    if (!content || sending || content.length > MAX || !post) return;
    setSending(true);
    setNoKey(false);
    try {
      const r = await api.post<ReplyResponse>(`/api/posts/${id}/reply`, { content });
      setMessages((m) => [...m, r.user_message, r.agent_message]);
      setSkillMap(r.skill_map);
      setText("");
      setPost((p) => (p ? { ...p, reply_count: p.reply_count + 1, status: p.status === "open" ? "answered" : p.status } : p));
      if (r.spawned_agents.length) {
        setSpawned((s) => [...s, ...r.spawned_agents]);
        void refreshAgents();
      }
      const review = r.new_posts.find((p) => p.kind === "concept_review" || p.kind === "progress");
      if (review) setReviewPost(review);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }), 50);
    } catch (e) {
      if (e instanceof ApiClientError && e.code === "no_api_key") setNoKey(true);
      else toast.show(errMsg(e));
    } finally {
      setSending(false);
    }
  }

  if (error) {
    return (
      <>
        <PageHeader title="Thread" back />
        <p className="p-8 text-center text-[#71767b]">{error}</p>
      </>
    );
  }
  if (!post || !agent) {
    return (
      <>
        <PageHeader title="Thread" back />
        <p className="p-8 text-center text-[#71767b]">Carregando…</p>
      </>
    );
  }

  const nodes = skillMap ?? agent.state.skill_map;
  const userHandle = me?.profile.handle ?? "você";
  const userName = me?.profile.display_name || userHandle;
  const over = text.length > MAX;

  return (
    <>
      <PageHeader title="Thread" back />
      <PostCard post={post} onLike={like} large linked={false} />

      {spawned.map((a) => (
        <Link
          key={a.id}
          href={`/agent/${a.handle}`}
          className="mx-4 mt-3 flex items-center gap-3 rounded-2xl border border-[#1d9bf0] bg-gradient-to-r from-[#1d9bf0]/20 to-[#f91880]/15 p-4 hover:brightness-110"
        >
          <span className="text-[28px]" aria-hidden>🎉</span>
          <span className="min-w-0 flex-1 text-[15px] leading-5">
            <b>Novo ramo de conhecimento:</b> @{a.handle} agora está no seu feed
          </span>
          <Avatar emoji={a.emoji} color={a.color} size="md" />
        </Link>
      ))}

      <section className="mx-4 my-3 overflow-hidden rounded-2xl border border-[#2f3336]">
        <button
          type="button"
          aria-expanded={mapOpen}
          onClick={() => setMapOpen((o) => !o)}
          className="flex w-full items-center justify-between px-4 py-3 text-left font-bold hover:bg-white/[0.03]"
        >
          <span className="flex items-center gap-2"><BranchIcon width={18} height={18} /> Mapa de habilidades</span>
          <ChevronIcon open={mapOpen} width={18} height={18} />
        </button>
        {mapOpen && (
          <div className="border-t border-[#2f3336]">
            <SkillMap nodes={nodes} focus={agent.state.current_focus} color={agent.color} />
          </div>
        )}
      </section>

      {messages.map((m) => (
        <Message key={m.id} m={m} agent={agent} userHandle={userHandle} userName={userName} />
      ))}
      {sending && <Typing agent={agent} />}

      {reviewPost && (
        <div className="px-4 py-3">
          <Link href="/home" className="text-[14px] text-[#1d9bf0] hover:underline">
            Ver revisão do conceito no feed →
          </Link>
        </div>
      )}

      <div className="sticky bottom-14 z-20 border-t border-[#2f3336] bg-black/85 p-3 backdrop-blur sm:bottom-0">
        {noKey && (
          <p role="alert" className="mb-2 rounded-xl bg-[#ffd400]/10 p-3 text-[14px] text-[#ffd400]">
            Para responder você precisa conectar uma IA.{" "}
            <Link href="/settings" className="font-bold underline">Adicionar chave de API</Link>
          </p>
        )}
        <div className="flex gap-3">
          <Avatar emoji="🧑" color="#536471" size="md" />
          <div className="min-w-0 flex-1">
            <label className="sr-only" htmlFor="reply">Poste sua resposta</label>
            <textarea
              id="reply"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void send();
              }}
              rows={3}
              placeholder="Poste sua resposta"
              disabled={sending}
              className="w-full resize-none bg-transparent py-2 text-[17px] leading-6 outline-none placeholder:text-[#71767b]"
            />
            <div className="flex items-center justify-end gap-3 border-t border-[#2f3336] pt-2">
              <span className={clsx("text-[13px]", over ? "text-[#f91880]" : text.length > MAX - 100 ? "text-[#ffd400]" : "text-[#71767b]")}>
                {text.length}/{MAX}
              </span>
              <button
                type="button"
                onClick={() => void send()}
                disabled={sending || !text.trim() || over}
                className="rounded-full bg-[#1d9bf0] px-5 py-2 text-[15px] font-bold text-white hover:bg-[#1a8cd8] disabled:opacity-50"
              >
                {sending ? "Enviando…" : "Responder"}
              </button>
            </div>
          </div>
        </div>
      </div>
      <div ref={endRef} />
    </>
  );
}
