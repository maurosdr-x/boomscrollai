import type { ReactNode } from "react";
import { RichText } from "./RichText";

/** Light markdown for skill files: headings, lists, fenced code, bold/inline code. React nodes only. */
export function MiniMarkdown({ text }: { text: string }) {
  const out: ReactNode[] = [];
  const lines = text.split("\n");
  let i = 0;
  let key = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith("```")) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) buf.push(lines[i++]);
      i++;
      out.push(
        <pre key={key++} className="my-2 overflow-x-auto rounded-xl border border-[#2f3336] bg-[#0b0b0b] p-3 font-mono text-[13px] leading-relaxed">
          {buf.join("\n")}
        </pre>,
      );
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      const size = ["text-[22px]", "text-[19px]", "text-[17px]", "text-[15px]"][h[1].length - 1];
      out.push(
        <h3 key={key++} className={`mt-4 mb-1 font-bold ${size}`}>
          <RichText text={h[2]} className="inline" />
        </h3>,
      );
      i++;
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*]\s+/, ""));
      out.push(
        <ul key={key++} className="my-1 list-disc space-y-0.5 pl-6">
          {items.map((it, n) => (
            <li key={n}><RichText text={it} className="inline" /></li>
          ))}
        </ul>,
      );
      continue;
    }
    if (line.trim() === "") {
      i++;
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() !== "" && !lines[i].startsWith("```") && !/^(#{1,4})\s+/.test(lines[i]) && !/^\s*[-*]\s+/.test(lines[i])) para.push(lines[i++]);
    out.push(<p key={key++} className="my-1"><RichText text={para.join("\n")} className="inline" /></p>);
  }
  return <div className="px-4 py-3 text-[15px] leading-6">{out}</div>;
}
