"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { AuthCard, inputCls, primaryBtn } from "@/components/AuthCard";

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const supabase = createSupabaseBrowserClient();
    const { data, error: err } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${location.origin}/auth/callback` },
    });
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    if (!data.session) {
      setConfirm(true);
      return;
    }
    router.replace("/onboarding");
    router.refresh();
  }

  if (confirm) {
    return (
      <AuthCard title="Confirme seu e-mail">
        <p className="text-[15px] leading-6">
          Enviamos um link de confirmação para <strong>{email}</strong>. Abra o e-mail e clique no link para continuar.
        </p>
        <Link href="/login" className="mt-6 inline-block text-[#1d9bf0] hover:underline">Voltar para o login</Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Crie sua conta">
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="sr-only">E-mail</span>
          <input type="email" required autoComplete="email" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
        </label>
        <label className="block">
          <span className="sr-only">Senha</span>
          <input type="password" required minLength={6} autoComplete="new-password" placeholder="Senha (mín. 6 caracteres)" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} />
        </label>
        {error && <p role="alert" className="text-[14px] text-[#f91880]">{error}</p>}
        <button type="submit" disabled={busy} className={primaryBtn}>{busy ? "Criando…" : "Criar conta"}</button>
      </form>
      <p className="mt-6 text-[15px] text-[#71767b]">
        Já tem conta? <Link href="/login" className="text-[#1d9bf0] hover:underline">Entrar</Link>
      </p>
    </AuthCard>
  );
}
