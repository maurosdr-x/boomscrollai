"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import clsx from "clsx";
import { AREAS } from "@/lib/areas";
import type { AddAreasRequest, AreaSlug, OnboardingResponse, TopicRequest, TopicResponse } from "@/lib/types";
import { ApiClientError, api, errMsg } from "@/lib/client-api";
import { useApp } from "./AppContext";
import { useToast } from "./Toast";
import { CloseIcon, PlusIcon } from "./Icons";

export const REFRESH_FEED_EVENT = "boomscroll:refresh-feed";
const MIN = 3;
const MAX = 500;

interface ComposerApi {
  open: () => void;
}
const Ctx = createContext<ComposerApi>({ open: () => {} });
export const useComposer = () => useContext(Ctx);

export function ComposerProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setOpen] = useState(false);
  const open = useCallback(() => setOpen(true), []);
  const close = useCallback(() => setOpen(false), []);
  const api = useMemo(() => ({ open }), [open]);
  return (
    <Ctx.Provider value={api}>
      {children}
      <FloatingButton />
      {isOpen && <ComposeModal onClose={close} />}
    </Ctx.Provider>
  );
}

function FloatingButton() {
  const { open } = useComposer();
  const path = usePathname();
  // on thread pages the reply box sits at the bottom of the column: lift the button above it on small screens
  const onThread = path.startsWith("/post/");
  return (
    <button
      type="button"
      onClick={open}
      aria-label="Adicionar novo conhecimento"
      title="Adicionar novo conhecimento"
      className={clsx(
        "fixed right-4 z-40 flex size-14 items-center justify-center rounded-md bg-accent text-on-accent shadow-lg transition-colors hover:bg-accent-hover sm:right-6",
        onThread ? "bottom-60 lg:bottom-6" : "bottom-20 sm:bottom-6",
      )}
    >
      <PlusIcon width={28} height={28} strokeWidth={2.4} />
    </button>
  );
}

function ComposeModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const path = usePathname();
  const toast = useToast();
  const { me, refresh } = useApp();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"topic" | "areas" | null>(null);
  const [error, setError] = useState<{ message: string; noKey: boolean } | null>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    taRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const followed = new Set<AreaSlug>(me?.areas ?? []);
  const available = AREAS.filter((a) => !followed.has(a.slug));
  const trimmed = text.trim();
  const tooShort = trimmed.length < MIN;
  const over = text.length > MAX;

  function notifyFeed() {
    if (path === "/home") window.dispatchEvent(new Event(REFRESH_FEED_EVENT));
  }

  async function submit() {
    if (busy || tooShort || over) return;
    setBusy("topic");
    setError(null);
    try {
      const r = await api.post<TopicResponse>("/api/topics", { content: trimmed } satisfies TopicRequest);
      onClose();
      await refresh();
      toast.show(`@${r.agent.handle} vai te ensinar isso`);
      notifyFeed();
      router.push(`/post/${r.request_post.id}`);
    } catch (e) {
      setError({ message: errMsg(e), noKey: e instanceof ApiClientError && e.code === "no_api_key" });
      setBusy(null);
    }
  }

  async function followArea(slug: AreaSlug) {
    if (busy) return;
    setBusy("areas");
    setError(null);
    try {
      const r = await api.post<OnboardingResponse>("/api/areas", { areas: [slug] } satisfies AddAreasRequest);
      onClose();
      await refresh();
      const name = AREAS.find((a) => a.slug === slug)?.name ?? slug;
      toast.show(`Você agora segue ${name}${r.agents[0] ? ` (@${r.agents[0].handle})` : ""}`);
      notifyFeed();
      if (path !== "/home") router.push("/home");
    } catch (e) {
      setError({ message: errMsg(e), noKey: false });
      setBusy(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-0 sm:p-4 sm:pt-[5vh]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Novo assunto"
        className="flex h-full w-full max-w-[680px] flex-col overflow-y-auto bg-surface p-3 sm:h-auto sm:max-h-[90vh] sm:rounded-lg"
      >
        <div className="flex items-center justify-between">
          <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-md p-2 hover:bg-hover">
            <CloseIcon width={20} height={20} />
          </button>
        </div>

        <div className="mt-2 flex gap-3 px-1">
          <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-line text-[20px]">🧑</span>
          <div className="min-w-0 flex-1">
            <label htmlFor="topic-request" className="sr-only">O que você quer aprender agora?</label>
            <textarea
              ref={taRef}
              id="topic-request"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void submit();
              }}
              rows={4}
              disabled={busy !== null}
              placeholder="O que você quer aprender agora?"
              className="w-full resize-none bg-transparent py-2 text-[20px] leading-6 outline-none placeholder:text-muted"
            />
            <p className="text-[13px] text-muted">Ex.: opções exóticas, consenso Raft, teoria dos grafos…</p>
          </div>
        </div>

        {error && (
          <p role="alert" className="mx-1 mt-3 rounded-lg bg-danger/10 p-3 text-[14px] text-danger">
            {error.message}
            {error.noKey && (
              <>
                {" "}
                <Link href="/settings" onClick={onClose} className="font-bold underline">
                  Adicionar chave de API
                </Link>
              </>
            )}
          </p>
        )}

        <div className="mt-3 flex items-center justify-end gap-3 border-t border-line px-1 pt-3">
          {busy === "topic" && <span className="mr-auto text-[14px] text-muted" aria-live="polite">Chamando o tutor certo…</span>}
          <span className={clsx("text-[13px]", over ? "text-danger" : text.length > MAX - 50 ? "text-warn" : "text-muted")}>
            {text.length}/{MAX}
          </span>
          <button
            type="button"
            onClick={() => void submit()}
            disabled={busy !== null || tooShort || over}
            className="rounded-md bg-accent px-5 py-2 text-[15px] font-bold text-on-accent hover:bg-accent-hover disabled:opacity-50"
          >
            {busy === "topic" ? "Postando…" : "Postar"}
          </button>
        </div>

        {available.length > 0 && (
          <div className="mt-4 border-t border-line px-1 pt-4">
            <h2 className="text-[15px] font-bold">Ou siga uma área</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {available.map((a) => (
                <button
                  key={a.slug}
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void followArea(a.slug)}
                  className="flex items-center gap-1.5 rounded-md border border-line-strong px-3 py-1.5 text-[14px] hover:bg-hover disabled:opacity-50"
                >
                  <span aria-hidden>{a.emoji}</span>
                  {a.name}
                </button>
              ))}
            </div>
            {busy === "areas" && <p className="mt-2 text-[13px] text-muted" aria-live="polite">Adicionando área…</p>}
          </div>
        )}
      </div>
    </div>
  );
}

export function NewTopicNavButton() {
  const { open } = useComposer();
  return (
    <button
      type="button"
      onClick={open}
      aria-label="Novo assunto"
      className="mt-4 flex size-[52px] items-center justify-center rounded-md bg-accent text-[17px] font-bold text-on-accent hover:bg-accent-hover xl:w-[90%] xl:min-w-[200px]"
    >
      <PlusIcon width={24} height={24} strokeWidth={2.4} className="xl:hidden" />
      <span className="hidden xl:inline">Novo assunto</span>
    </button>
  );
}
