"use client";
import { useRouter } from "next/navigation";
import { BackIcon } from "./Icons";

export function PageHeader({ title, back, children }: { title: string; back?: boolean; children?: React.ReactNode }) {
  const router = useRouter();
  return (
    <div className="sticky top-0 z-30 border-b border-[#2f3336] bg-black/65 backdrop-blur">
      <div className="flex items-center gap-6 px-4 py-3">
        {back && (
          <button type="button" aria-label="Voltar" onClick={() => router.back()} className="-ml-2 rounded-full p-2 hover:bg-white/10">
            <BackIcon width={20} height={20} />
          </button>
        )}
        <h1 className="text-[20px] font-bold leading-6">{title}</h1>
      </div>
      {children}
    </div>
  );
}
