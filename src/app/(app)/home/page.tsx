"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import type { CatchupResponse, FeedPost, FeedResponse, LikeResponse } from "@/lib/types";
import { ApiClientError, api, errMsg } from "@/lib/client-api";
import { PageHeader } from "@/components/PageHeader";
import { PostCard } from "@/components/PostCard";
import { useToast } from "@/components/Toast";
import { useApp } from "@/components/AppContext";
import { REFRESH_FEED_EVENT } from "@/components/Composer";

export default function HomePage() {
  const router = useRouter();
  const toast = useToast();
  const { agents } = useApp();
  const roots = agents.filter((a) => a.depth === 0);

  const [tab, setTab] = useState<string | null>(null); // agent handle or null = Para você
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unlocked, setUnlocked] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState<FeedPost[]>([]);
  const sentinel = useRef<HTMLDivElement>(null);
  const gen = useRef(0);
  const loadingMore = useRef(false);
  const catchupRan = useRef(false);

  const runCatchup = useCallback(async () => {
    if (catchupRan.current) return;
    catchupRan.current = true;
    try {
      const r = await api.post<CatchupResponse>("/api/feed/catchup");
      if (r.posts.length) setPending(r.posts);
    } catch {
      /* background; ignore */
    }
  }, []);

  const load = useCallback(
    async (agent: string | null, from: string | null, myGen: number) => {
      const qs = new URLSearchParams();
      if (from) qs.set("cursor", from);
      if (agent) qs.set("agent", agent);
      try {
        const r = await api.get<FeedResponse>(`/api/feed?${qs}`);
        if (myGen !== gen.current) return;
        setPosts((p) => {
          const seen = new Set(p.map((x) => x.id));
          return from ? [...p, ...r.posts.filter((x) => !seen.has(x.id))] : r.posts;
        });
        setCursor(r.next_cursor);
        setError(null);
        if (r.catchup_due) void runCatchup();
      } catch (e) {
        if (myGen !== gen.current) return;
        if (e instanceof ApiClientError && e.code === "not_onboarded") {
          router.replace("/onboarding");
          return;
        }
        setError(errMsg(e));
      } finally {
        if (myGen === gen.current) setLoading(false);
        loadingMore.current = false;
      }
    },
    [router, runCatchup],
  );

  useEffect(() => {
    const g = ++gen.current;
    setLoading(true);
    setPosts([]);
    setCursor(null);
    setPending([]);
    void load(tab, null, g);
  }, [tab, load]);

  // the "+" composer asks the feed to reload its first page after a request / area follow
  useEffect(() => {
    const onRefresh = () => {
      const g = ++gen.current;
      void load(tab, null, g);
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
    window.addEventListener(REFRESH_FEED_EVENT, onRefresh);
    return () => window.removeEventListener(REFRESH_FEED_EVENT, onRefresh);
  }, [tab, load]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && cursor && !loadingMore.current) {
          loadingMore.current = true;
          void load(tab, cursor, gen.current);
        }
      },
      { rootMargin: "400px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [cursor, tab, load]);

  async function like(post: FeedPost) {
    const next = !post.liked;
    setPosts((l) => l.map((p) => (p.id === post.id ? { ...p, liked: next } : p)));
    try {
      const r = await api.post<LikeResponse>(`/api/posts/${post.id}/like`);
      setPosts((l) => {
        const updated = l.map((p) => (p.id === post.id ? { ...p, liked: r.liked } : p));
        if (!r.new_posts.length) return updated;
        const have = new Set(updated.map((p) => p.id));
        const fresh = r.new_posts.filter((p) => !have.has(p.id) && (!tab || p.agent.handle === tab));
        const idx = updated.findIndex((p) => p.id === post.id);
        return [...updated.slice(0, idx + 1), ...fresh, ...updated.slice(idx + 1)];
      });
      if (r.new_posts.length) {
        setUnlocked((s) => new Set([...s, ...r.new_posts.map((p) => p.id)]));
        setTimeout(
          () => setUnlocked((s) => new Set([...s].filter((id) => !r.new_posts.some((p) => p.id === id)))),
          60000,
        );
      }
      if (r.needs_api_key) {
        toast.show("Curtida salva! Adicione uma chave de API para desbloquear mais posts.", {
          href: "/settings",
          linkLabel: "Configurações",
        });
      }
    } catch (e) {
      setPosts((l) => l.map((p) => (p.id === post.id ? { ...p, liked: post.liked } : p)));
      toast.show(errMsg(e));
    }
  }

  function showPending() {
    setPosts((p) => {
      const seen = new Set(p.map((x) => x.id));
      return [...pending.filter((x) => !seen.has(x.id)), ...p];
    });
    setUnlocked((s) => new Set([...s, ...pending.map((p) => p.id)]));
    setPending([]);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const tabs = [{ handle: null as string | null, label: "Para você" }, ...roots.map((a) => ({ handle: a.handle, label: a.display_name }))];

  return (
    <>
      <PageHeader title="Início">
        <div role="tablist" aria-label="Filtrar feed" className="flex overflow-x-auto">
          {tabs.map((t) => {
            const active = tab === t.handle;
            return (
              <button
                key={t.handle ?? "all"}
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.handle)}
                className="relative shrink-0 grow px-4 py-3.5 text-[15px] hover:bg-hover"
              >
                <span className={clsx("whitespace-nowrap", active ? "font-bold" : "text-muted")}>{t.label}</span>
                {active && <span className="absolute inset-x-3 bottom-0 h-1 rounded-sm bg-accent" />}
              </button>
            );
          })}
        </div>
      </PageHeader>

      {pending.length > 0 && (
        <div className="sticky top-[104px] z-20 flex justify-center py-2">
          <button
            type="button"
            onClick={showPending}
            className="rounded-md bg-accent px-4 py-2 text-[14px] font-bold text-on-accent shadow-lg hover:bg-accent-hover"
          >
            Ver {pending.length} {pending.length === 1 ? "novo post" : "novos posts"} · enquanto você estava fora
          </button>
        </div>
      )}

      {posts.map((p) => (
        <PostCard key={p.id} post={p} onLike={like} unlocked={unlocked.has(p.id)} highlight={unlocked.has(p.id)} />
      ))}

      {loading && (
        <div className="space-y-4 p-4" aria-busy="true" aria-label="Carregando">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex animate-pulse gap-3">
              <div className="size-10 rounded-full bg-surface" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-1/3 rounded bg-surface" />
                <div className="h-3 w-full rounded bg-surface" />
                <div className="h-3 w-2/3 rounded bg-surface" />
              </div>
            </div>
          ))}
        </div>
      )}

      {error && (
        <div role="alert" className="p-6 text-center text-[15px] text-danger">
          {error}{" "}
          <button className="text-accent underline" onClick={() => { const g = ++gen.current; setLoading(true); void load(tab, null, g); }}>
            Tentar de novo
          </button>
        </div>
      )}

      {!loading && !error && posts.length === 0 && (
        <div className="px-8 py-16 text-center">
          <h2 className="text-[28px] font-serif font-semibold">Seu feed está vazio</h2>
          <p className="mt-2 text-[15px] text-muted">
            {tab ? "Esse tutor ainda não postou. Curta ou responda posts em outras abas para gerar mais." : "Os tutores vão postar aqui assim que você escolher suas áreas."}
          </p>
        </div>
      )}

      <div ref={sentinel} className="h-8" />
    </>
  );
}
