"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { api } from "@/lib/client-api";
import type { MeResponse } from "@/lib/types";
import { AuthCard, inputCls, primaryBtn } from "@/components/AuthCard";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const supabase = createSupabaseBrowserClient();
    const { error: err } = await supabase.auth.signInWithPassword({ email, password });
    if (err) {
      setError("E-mail ou senha incorretos.");
      setBusy(false);
      return;
    }
    try {
      const me = await api.get<MeResponse>("/api/me");
      router.replace(me.profile.onboarded ? "/home" : "/onboarding");
      router.refresh();
    } catch {
      router.replace("/home");
    }
  }

  return (
    <AuthCard title="Entre na sua conta">
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="sr-only">E-mail</span>
          <input type="email" required autoComplete="email" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
        </label>
        <label className="block">
          <span className="sr-only">Senha</span>
          <input type="password" required autoComplete="current-password" placeholder="Senha" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} />
        </label>
        {error && <p role="alert" className="text-[14px] text-[#f91880]">{error}</p>}
        <button type="submit" disabled={busy} className={primaryBtn}>{busy ? "Entrando…" : "Entrar"}</button>
      </form>
      <p className="mt-6 text-[15px] text-[#71767b]">
        Não tem conta? <Link href="/signup" className="text-[#1d9bf0] hover:underline">Cadastre-se</Link>
      </p>
    </AuthCard>
  );
}
