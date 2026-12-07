"use client";
import { useEffect, useState } from "react";
import clsx from "clsx";
import type { ApiKeyInfo, MeResponse, ProviderId, SaveKeyResponse } from "@/lib/types";
import { api, errMsg } from "@/lib/client-api";
import { useToast } from "./Toast";

export const PROVIDER_META: { id: ProviderId; name: string; vendor: string; emoji: string; placeholder: string; url: string }[] = [
  { id: "openai", name: "ChatGPT", vendor: "OpenAI", emoji: "🟢", placeholder: "sk-…", url: "https://platform.openai.com/api-keys" },
  { id: "anthropic", name: "Claude", vendor: "Anthropic", emoji: "🟠", placeholder: "sk-ant-…", url: "https://console.anthropic.com/settings/keys" },
  { id: "google", name: "Gemini", vendor: "Google", emoji: "🔵", placeholder: "AIza…", url: "https://aistudio.google.com/apikey" },
];

export const SECURITY_NOTE =
  "Sua chave é criptografada no servidor com criptografia híbrida pós-quântica (X-Wing: ML-KEM-768 + X25519, AES-256-GCM). Ela nunca volta para o navegador.";

function ProviderCard({
  meta,
  info,
  isDefault,
  models,
  preferredModel,
  onChanged,
  onDefault,
  onModel,
}: {
  meta: (typeof PROVIDER_META)[number];
  info: ApiKeyInfo | undefined;
  isDefault: boolean;
  models: string[];
  preferredModel: string | null;
  onChanged: (provider: ProviderId, info: ApiKeyInfo | null, models?: string[]) => void;
  onDefault: (p: ProviderId) => void;
  onModel: (p: ProviderId, m: string) => void;
}) {
  const toast = useToast();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!value.trim()) return;
    setBusy(true);
    setError(null);
    const key = value.trim();
    try {
      const res = await api.post<SaveKeyResponse>("/api/keys", { provider: meta.id, api_key: key, make_default: true });
      onChanged(meta.id, res.key, res.models);
      toast.show(`Chave ${meta.name} validada e salva.`);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setValue(""); // never keep the key longer than needed
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api.del(`/api/keys?provider=${meta.id}`);
      onChanged(meta.id, null);
      toast.show(`Chave ${meta.name} removida.`);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  const currentModel = info?.model ?? (isDefault ? preferredModel : null);

  return (
    <section className={clsx("rounded-2xl border p-4", isDefault ? "border-[#1d9bf0]" : "border-[#2f3336]")}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-2xl" aria-hidden>{meta.emoji}</span>
          <div>
            <h3 className="font-bold leading-5">{meta.name}</h3>
            <p className="text-[13px] text-[#71767b]">{meta.vendor}</p>
          </div>
        </div>
        {info ? (
          <span className="rounded-full bg-[#00ba7c]/15 px-2 py-0.5 text-[12px] font-bold text-[#00ba7c]">
            conectada · {info.key_hint}
          </span>
        ) : (
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[12px] text-[#71767b]">sem chave</span>
        )}
      </div>

      <form
        className="mt-3 flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label className="sr-only" htmlFor={`key-${meta.id}`}>Chave de API {meta.name}</label>
        <input
          id={`key-${meta.id}`}
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={info ? "Substituir chave…" : meta.placeholder}
          className="min-w-0 flex-1 rounded-md border border-[#2f3336] bg-transparent px-3 py-2 text-[15px] placeholder:text-[#71767b] focus:border-[#1d9bf0]"
        />
        <button
          type="submit"
          disabled={busy || value.trim().length < 8}
          className="rounded-full bg-[#eff3f4] px-4 py-2 text-[14px] font-bold text-black hover:bg-[#d7dbdc] disabled:opacity-50"
        >
          {busy ? "Validando…" : "Salvar e validar"}
        </button>
      </form>
      <a href={meta.url} target="_blank" rel="noreferrer noopener" className="mt-1 inline-block text-[13px] text-[#1d9bf0] hover:underline">
        Obter uma chave
      </a>
      {error && <p role="alert" className="mt-2 text-[13px] text-[#f91880]">{error}</p>}

      {info && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#2f3336] pt-3">
          <label className="flex items-center gap-2 text-[14px]">
            <input
              type="radio"
              name="default-provider"
              checked={isDefault}
              onChange={() => onDefault(meta.id)}
              className="accent-[#1d9bf0]"
            />
            Usar como padrão
          </label>
          <label className="flex items-center gap-2 text-[14px]">
            <span className="text-[#71767b]">Modelo</span>
            <select
              value={currentModel ?? ""}
              onChange={(e) => onModel(meta.id, e.target.value)}
              className="max-w-[200px] rounded-md border border-[#2f3336] bg-black px-2 py-1 text-[14px]"
            >
              {!currentModel && <option value="">(automático)</option>}
              {currentModel && !models.includes(currentModel) && <option value={currentModel}>{currentModel}</option>}
              {models.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => void remove()}
            disabled={busy}
            className="ml-auto rounded-full border border-[#f91880]/50 px-3 py-1 text-[13px] font-bold text-[#f91880] hover:bg-[#f91880]/10 disabled:opacity-50"
          >
            Remover
          </button>
        </div>
      )}
    </section>
  );
}

/** Shared by onboarding and settings. Pass the current /api/me; onUpdate receives a fresh copy. */
export function ApiKeyForm({ me, onUpdate }: { me: MeResponse; onUpdate: (me: MeResponse) => void }) {
  const toast = useToast();
  const [models, setModels] = useState<Partial<Record<ProviderId, string[]>>>({});
  const prefProvider = me.profile.preferred_provider;

  const keyProviders = me.keys.map((k) => k.provider).join(",");
  useEffect(() => {
    const list = keyProviders ? (keyProviders.split(",") as ProviderId[]) : [];
    for (const p of list) {
      api
        .get<{ models: string[] }>(`/api/keys/models?provider=${p}`)
        .then((r) => setModels((m) => (m[p] ? m : { ...m, [p]: r.models })))
        .catch(() => {});
    }
  }, [keyProviders]);

  function changed(provider: ProviderId, info: ApiKeyInfo | null, ms?: string[]) {
    if (ms) setModels((m) => ({ ...m, [provider]: ms }));
    const keys = me.keys.filter((k) => k.provider !== provider);
    if (info) keys.push(info);
    let profile = me.profile;
    if (info) profile = { ...profile, preferred_provider: provider, preferred_model: info.model ?? profile.preferred_model };
    else if (profile.preferred_provider === provider) profile = { ...profile, preferred_provider: keys[0]?.provider ?? null, preferred_model: null };
    onUpdate({ ...me, keys, profile });
  }

  async function patch(body: { preferred_provider?: ProviderId; preferred_model?: string }, next: Partial<MeResponse["profile"]>) {
    try {
      await api.patch("/api/profile", body);
      onUpdate({ ...me, profile: { ...me.profile, ...next } });
    } catch (e) {
      toast.show(errMsg(e));
    }
  }

  return (
    <div className="space-y-3">
      {PROVIDER_META.map((meta) => {
        const info = me.keys.find((k) => k.provider === meta.id);
        return (
          <ProviderCard
            key={meta.id}
            meta={meta}
            info={info}
            isDefault={prefProvider === meta.id}
            models={models[meta.id] ?? []}
            preferredModel={me.profile.preferred_model}
            onChanged={changed}
            onDefault={(p) => void patch({ preferred_provider: p }, { preferred_provider: p })}
            onModel={(p, m) =>
              void patch({ preferred_provider: p, preferred_model: m }, { preferred_provider: p, preferred_model: m })
            }
          />
        );
      })}
      <p className="flex gap-2 rounded-xl bg-white/5 p-3 text-[13px] leading-5 text-[#71767b]">
        <span aria-hidden>🔒</span>
        <span>{SECURITY_NOTE}</span>
      </p>
    </div>
  );
}
