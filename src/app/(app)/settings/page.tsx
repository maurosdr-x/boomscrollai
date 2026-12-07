"use client";
import { useEffect, useState } from "react";
import type { MeResponse, Profile } from "@/lib/types";
import { api, errMsg } from "@/lib/client-api";
import { PageHeader } from "@/components/PageHeader";
import { ApiKeyForm } from "@/components/ApiKeyForm";
import { useToast } from "@/components/Toast";
import { useApp } from "@/components/AppContext";

export default function SettingsPage() {
  const toast = useToast();
  const { setMe: setCtxMe } = useApp();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<MeResponse>("/api/me")
      .then((m) => {
        setMe(m);
        setName(m.profile.display_name ?? "");
      })
      .catch((e) => setError(errMsg(e)));
  }, []);

  function update(m: MeResponse) {
    setMe(m);
    setCtxMe(m);
  }

  async function saveName() {
    if (!me || !name.trim()) return;
    setSaving(true);
    try {
      const r = await api.patch<{ profile: Profile }>("/api/profile", { display_name: name.trim() });
      update({ ...me, profile: r.profile });
      toast.show("Nome atualizado.");
    } catch (e) {
      toast.show(errMsg(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader title="Configurações" />
      {error && <p role="alert" className="p-4 text-[#f91880]">{error}</p>}
      {!me && !error && <p className="p-8 text-center text-[#71767b]">Carregando…</p>}
      {me && (
        <div className="space-y-6 p-4">
          <section>
            <h2 className="text-[20px] font-extrabold">Perfil</h2>
            <form
              className="mt-2 flex flex-col gap-2 sm:flex-row"
              onSubmit={(e) => {
                e.preventDefault();
                void saveName();
              }}
            >
              <label className="sr-only" htmlFor="display-name">Nome de exibição</label>
              <input
                id="display-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={50}
                className="min-w-0 flex-1 rounded-md border border-[#2f3336] bg-transparent px-3 py-2 text-[15px] focus:border-[#1d9bf0]"
              />
              <button
                type="submit"
                disabled={saving || !name.trim() || name.trim() === me.profile.display_name}
                className="rounded-full bg-[#eff3f4] px-4 py-2 text-[14px] font-bold text-black hover:bg-[#d7dbdc] disabled:opacity-50"
              >
                Salvar nome
              </button>
            </form>
            <p className="mt-1 text-[13px] text-[#71767b]">@{me.profile.handle}</p>
          </section>
          <section>
            <h2 className="text-[20px] font-extrabold">Sua IA (traga sua própria chave)</h2>
            <p className="mb-3 mt-1 text-[14px] leading-5 text-[#71767b]">
              Curtidas que desbloqueiam posts e respostas socráticas usam a sua chave. Os posts iniciais funcionam sem ela.
            </p>
            <ApiKeyForm me={me} onUpdate={update} />
          </section>
        </div>
      )}
    </>
  );
}
