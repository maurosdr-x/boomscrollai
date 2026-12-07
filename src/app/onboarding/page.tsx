"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { AREAS, MIN_AREAS } from "@/lib/areas";
import type { AreaSlug, MeResponse, OnboardingRequest, OnboardingResponse } from "@/lib/types";
import { api, errMsg } from "@/lib/client-api";
import { ToastProvider } from "@/components/Toast";
import { Avatar } from "@/components/Avatar";
import { ApiKeyForm } from "@/components/ApiKeyForm";
import { LogoMark } from "@/components/Icons";

function Onboarding() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [selected, setSelected] = useState<AreaSlug[]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [me, setMe] = useState<MeResponse | null>(null);

  useEffect(() => {
    api
      .get<MeResponse>("/api/me")
      .then((m) => {
        setMe(m);
        if (m.profile.onboarded) router.replace("/home");
      })
      .catch(() => {});
  }, [router]);

  const toggle = (s: AreaSlug) => setSelected((l) => (l.includes(s) ? l.filter((x) => x !== s) : [...l, s]));

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const body: OnboardingRequest = { areas: selected, ...(name.trim() ? { display_name: name.trim() } : {}) };
      await api.post<OnboardingResponse>("/api/onboarding", body);
      const fresh = await api.get<MeResponse>("/api/me").catch(() => me);
      if (fresh) setMe(fresh);
      setStep(2);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-[720px] px-4 py-8">
      <LogoMark width={36} height={36} className="text-accent" />
      {step === 1 ? (
        <>
          <h1 className="mt-4 text-[28px] font-serif font-semibold leading-8">O que você quer aprender?</h1>
          <p className="mt-2 text-[15px] text-muted">
            Cada área vira um tutor socrático no seu feed. Escolha pelo menos {MIN_AREAS}.
          </p>
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {AREAS.map((a) => {
              const on = selected.includes(a.slug);
              return (
                <button
                  key={a.slug}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(a.slug)}
                  className={clsx(
                    "flex items-start gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-hover",
                    on ? "border-accent bg-accent/10" : "border-line",
                  )}
                >
                  <Avatar emoji={a.emoji} color={a.color} size="lg" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold leading-5">{a.name}</span>
                    <span className="block text-[13px] text-muted">@{a.handle}</span>
                    <span className="mt-1 block text-[14px] leading-5 text-fg-2">{a.bio}</span>
                  </span>
                  <span
                    aria-hidden
                    className={clsx("mt-1 flex size-5 shrink-0 items-center justify-center rounded-md border text-[12px]", on ? "border-accent bg-accent text-on-accent" : "border-line-strong")}
                  >
                    {on && "✓"}
                  </span>
                </button>
              );
            })}
          </div>
          <label className="mt-6 block">
            <span className="text-[14px] text-muted">Nome de exibição (opcional)</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={50}
              placeholder="Como devemos te chamar?"
              className="mt-1 w-full rounded-md border border-line bg-surface px-3 py-2.5 text-[15px] placeholder:text-muted focus:border-accent"
            />
          </label>
          {error && <p role="alert" className="mt-3 text-[14px] text-danger">{error}</p>}
          <div className="sticky bottom-0 mt-6 flex items-center justify-between gap-3 border-t border-line bg-bg/85 py-3 backdrop-blur">
            <span className={clsx("text-[14px]", selected.length >= MIN_AREAS ? "text-success" : "text-muted")}>
              {selected.length >= MIN_AREAS ? `${selected.length} áreas escolhidas` : `Escolha pelo menos ${MIN_AREAS} (${selected.length}/${MIN_AREAS})`}
            </span>
            <button
              type="button"
              disabled={selected.length < MIN_AREAS || busy}
              onClick={() => void submit()}
              className="rounded-md bg-accent px-6 py-2.5 text-[15px] font-bold text-on-accent hover:bg-accent-hover disabled:opacity-50"
            >
              {busy ? "Montando seu feed…" : "Continuar"}
            </button>
          </div>
        </>
      ) : (
        <>
          <h1 className="mt-4 text-[28px] font-serif font-semibold leading-8">Conecte sua IA</h1>
          <p className="mt-2 text-[15px] leading-5 text-muted">
            Traga sua própria chave para curtir (desbloquear posts) e responder aos tutores. As perguntas iniciais já funcionam sem chave.
          </p>
          <div className="mt-5">
            {me ? <ApiKeyForm me={me} onUpdate={setMe} /> : <p className="text-muted">Carregando…</p>}
          </div>
          <div className="mt-6 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => router.replace("/home")}
              className="rounded-md border border-line-strong px-5 py-2.5 text-[15px] font-bold hover:bg-hover"
            >
              {me && me.keys.length > 0 ? "Ir para o feed" : "Pular por enquanto"}
            </button>
          </div>
        </>
      )}
    </main>
  );
}

export default function OnboardingPage() {
  return (
    <ToastProvider>
      <Onboarding />
    </ToastProvider>
  );
}
