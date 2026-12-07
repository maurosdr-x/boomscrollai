"use client";
import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import Link from "next/link";

interface ToastItem {
  id: number;
  message: string;
  href?: string;
  linkLabel?: string;
}
interface ToastApi {
  show: (message: string, opts?: { href?: string; linkLabel?: string }) => void;
}

const Ctx = createContext<ToastApi>({ show: () => {} });
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const show = useCallback<ToastApi["show"]>((message, opts) => {
    const id = nextId.current++;
    setItems((l) => [...l, { id, message, ...opts }]);
    setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), 5000);
  }, []);
  const api = useMemo(() => ({ show }), [show]);

  return (
    <Ctx.Provider value={api}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 sm:bottom-6"
      >
        {items.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto flex max-w-md items-center gap-3 rounded-lg bg-accent px-4 py-3 text-[15px] text-on-accent shadow-lg"
          >
            <span>{t.message}</span>
            {t.href && (
              <Link href={t.href} className="font-bold underline">
                {t.linkLabel ?? "Abrir"}
              </Link>
            )}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
