"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import clsx from "clsx";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { AppProvider, agentProgress, buildTree, flattenTree, useApp } from "./AppContext";
import { ToastProvider } from "./Toast";
import { Avatar } from "./Avatar";
import { ProgressBar } from "./ProgressBar";
import { GearIcon, HomeIcon, LogoMark, LogoutIcon, UsersIcon, BranchIcon } from "./Icons";

const NAV = [
  { href: "/home", label: "Início", Icon: HomeIcon },
  { href: "/agents", label: "Agentes", Icon: UsersIcon },
  { href: "/settings", label: "Configurações", Icon: GearIcon },
];

function useLogout() {
  const router = useRouter();
  return async () => {
    await createSupabaseBrowserClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  };
}

function LeftNav() {
  const path = usePathname();
  const logout = useLogout();
  return (
    <header className="sticky top-0 hidden h-screen w-[68px] shrink-0 flex-col items-center px-2 py-2 sm:flex xl:w-[260px] xl:items-start xl:px-3">
      <Link href="/home" aria-label="BoomScrollAI" className="rounded-full p-3 text-[#1d9bf0] hover:bg-white/10">
        <LogoMark width={28} height={28} />
      </Link>
      <nav aria-label="Principal" className="mt-1 flex flex-col gap-1">
        {NAV.map(({ href, label, Icon }) => {
          const active = path === href || path.startsWith(href + "/") || (href === "/agents" && path.startsWith("/agent/"));
          return (
            <Link
              key={href}
              href={href}
              aria-label={label}
              aria-current={active ? "page" : undefined}
              className={clsx("flex w-fit items-center gap-5 rounded-full p-3 text-[20px] hover:bg-white/10 xl:pr-6", active && "font-bold")}
            >
              <Icon width={26} height={26} strokeWidth={active ? 2.4 : 1.8} />
              <span className="hidden xl:inline">{label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => void logout()}
          aria-label="Sair"
          className="flex w-fit items-center gap-5 rounded-full p-3 text-left text-[20px] hover:bg-white/10 xl:pr-6"
        >
          <LogoutIcon width={26} height={26} />
          <span className="hidden xl:inline">Sair</span>
        </button>
      </nav>
    </header>
  );
}

function BottomBar() {
  const path = usePathname();
  const logout = useLogout();
  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-[#2f3336] bg-black/85 backdrop-blur sm:hidden"
    >
      {NAV.map(({ href, label, Icon }) => {
        const active = path === href || path.startsWith(href + "/") || (href === "/agents" && path.startsWith("/agent/"));
        return (
          <Link
            key={href}
            href={href}
            aria-label={label}
            aria-current={active ? "page" : undefined}
            className={clsx("flex flex-1 items-center justify-center py-3", active ? "text-white" : "text-[#71767b]")}
          >
            <Icon width={26} height={26} strokeWidth={active ? 2.4 : 1.8} />
          </Link>
        );
      })}
      <button type="button" onClick={() => void logout()} aria-label="Sair" className="flex flex-1 items-center justify-center py-3 text-[#71767b]">
        <LogoutIcon width={26} height={26} />
      </button>
    </nav>
  );
}

function RightRail() {
  const { agents, agentsLoaded } = useApp();
  const list = flattenTree(buildTree(agents));
  return (
    <aside className="sticky top-0 hidden h-screen w-[350px] shrink-0 overflow-y-auto px-4 py-3 lg:block">
      <section className="overflow-hidden rounded-2xl border border-[#2f3336]">
        <h2 className="px-4 py-3 text-[20px] font-extrabold">Seus tutores</h2>
        {!agentsLoaded && <p className="px-4 pb-3 text-[14px] text-[#71767b]">Carregando…</p>}
        {agentsLoaded && list.length === 0 && <p className="px-4 pb-3 text-[14px] text-[#71767b]">Nenhum tutor ainda.</p>}
        <ul>
          {list.map(({ agent: a, indent }) => (
            <li key={a.id}>
              <Link
                href={`/agent/${a.handle}`}
                className="flex items-center gap-3 py-3 pr-4 hover:bg-white/[0.03]"
                style={{ paddingLeft: 16 + indent * 20 }}
              >
                <Avatar emoji={a.emoji} color={a.color} size="md" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-bold leading-5">{a.display_name}</span>
                    {a.depth > 0 && (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#1d9bf0]/15 px-1.5 text-[11px] font-bold text-[#1d9bf0]">
                        <BranchIcon width={11} height={11} /> ramo
                      </span>
                    )}
                  </div>
                  <div className="truncate text-[13px] text-[#71767b]">@{a.handle}</div>
                  <div className="mt-1.5">
                    <ProgressBar value={agentProgress(a)} color={a.color} label={`Progresso de @${a.handle}`} />
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section className="mt-4 rounded-2xl border border-[#2f3336] p-4">
        <h2 className="text-[20px] font-extrabold">Como funciona</h2>
        <ul className="mt-2 space-y-2 text-[14px] leading-5 text-[#c7cbcd]">
          <li>❤️ <b>Curtir desbloqueia</b> novos posts do mesmo tutor.</li>
          <li>💬 <b>Responder abre uma thread socrática</b>: o tutor avalia e faz a próxima pergunta.</li>
          <li>🌱 <b>Ramos viram novas contas</b> quando você domina uma subárea.</li>
        </ul>
      </section>
    </aside>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <AppProvider>
        <div className="mx-auto flex min-h-screen w-full max-w-[1265px] justify-center">
          <LeftNav />
          <main className="min-h-screen w-full max-w-[600px] border-x border-[#2f3336] pb-16 sm:pb-0">{children}</main>
          <RightRail />
        </div>
        <BottomBar />
      </AppProvider>
    </ToastProvider>
  );
}
