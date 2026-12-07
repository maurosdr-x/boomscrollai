import { LogoMark } from "./Icons";

export function AuthCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-[400px]">
        <LogoMark width={44} height={44} className="text-[#1d9bf0]" />
        <h1 className="mt-6 text-[31px] font-extrabold leading-9">Aprenda rolando o feed.</h1>
        <p className="mt-2 text-[15px] text-[#71767b]">{title}</p>
        <div className="mt-6">{children}</div>
      </div>
    </main>
  );
}

export const inputCls =
  "w-full rounded-md border border-[#2f3336] bg-transparent px-3 py-3 text-[17px] placeholder:text-[#71767b] focus:border-[#1d9bf0]";
export const primaryBtn =
  "w-full rounded-full bg-[#eff3f4] px-4 py-3 text-[15px] font-bold text-black hover:bg-[#d7dbdc] disabled:opacity-50";
