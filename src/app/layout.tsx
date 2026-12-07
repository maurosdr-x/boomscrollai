import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BoomScrollAI",
  description: "Aprenda rolando o feed.",
};
export const viewport: Viewport = { themeColor: "#262624" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen bg-bg text-fg antialiased">{children}</body>
    </html>
  );
}
