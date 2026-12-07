import { LogoMark } from "./Icons";

export function AuthCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-[400px]">
        <LogoMark width={44} height={44} className="text-accent" />
        <h1 className="mt-6 text-[31px] font-serif font-semibold leading-9">Aprenda rolando o feed.</h1>
        <p className="mt-2 text-[15px] text-muted">{title}</p>
        <div className="mt-6">{children}</div>
      </div>
    </main>
  );
}

export const inputCls =
  "w-full rounded-md border border-line bg-surface px-3 py-3 text-[17px] placeholder:text-muted focus:border-accent";
export const primaryBtn =
  "w-full rounded-md bg-accent px-4 py-3 text-[15px] font-bold text-on-accent hover:bg-accent-hover disabled:opacity-50";
