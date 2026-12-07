"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import clsx from "clsx";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { AppProvider } from "./AppContext";
import { ToastProvider } from "./Toast";
import { ComposerProvider, NewTopicNavButton } from "./Composer";
import { GearIcon, HomeIcon, LogoMark, LogoutIcon, UsersIcon } from "./Icons";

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
    <header className="sticky top-0 hidden h-screen w-[68px] shrink-0 flex-col bg-nav items-center px-2 py-2 sm:flex xl:w-[260px] xl:items-start xl:px-3">
      <Link href="/home" aria-label="BoomScrollAI" className="rounded-md p-3 text-accent hover:bg-hover">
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
              className={clsx("flex w-fit items-center gap-5 rounded-md p-3 text-[20px] hover:bg-hover xl:pr-6", active && "font-bold")}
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
          className="flex w-fit items-center gap-5 rounded-md p-3 text-left text-[20px] hover:bg-hover xl:pr-6"
        >
          <LogoutIcon width={26} height={26} />
          <span className="hidden xl:inline">Sair</span>
        </button>
      </nav>
      <NewTopicNavButton />
    </header>
  );
}

function BottomBar() {
  const path = usePathname();
  const logout = useLogout();
  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-nav sm:hidden"
    >
      {NAV.map(({ href, label, Icon }) => {
        const active = path === href || path.startsWith(href + "/") || (href === "/agents" && path.startsWith("/agent/"));
        return (
          <Link
            key={href}
            href={href}
            aria-label={label}
            aria-current={active ? "page" : undefined}
            className={clsx("flex flex-1 items-center justify-center py-3", active ? "text-fg" : "text-muted")}
          >
            <Icon width={26} height={26} strokeWidth={active ? 2.4 : 1.8} />
          </Link>
        );
      })}
      <button type="button" onClick={() => void logout()} aria-label="Sair" className="flex flex-1 items-center justify-center py-3 text-muted">
        <LogoutIcon width={26} height={26} />
      </button>
    </nav>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <AppProvider>
        <ComposerProvider>
          <div className="mx-auto flex min-h-screen w-full max-w-[960px] justify-center">
            <LeftNav />
            <main className="min-h-screen w-full max-w-[680px] border-x border-line pb-16 sm:pb-0">{children}</main>
          </div>
          <BottomBar />
        </ComposerProvider>
      </AppProvider>
    </ToastProvider>
  );
}
