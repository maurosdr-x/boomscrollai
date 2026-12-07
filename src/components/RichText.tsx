import { Fragment, type ReactNode } from "react";

function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /`([^`\n]+)`|\*\*([^*\n]+)\*\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) {
      out.push(
        <code key={`${keyBase}-c${i++}`} className="rounded bg-white/10 px-1 py-0.5 font-mono text-[0.92em]">
          {m[1]}
        </code>,
      );
    } else {
      out.push(<strong key={`${keyBase}-b${i++}`} className="font-bold">{m[2]}</strong>);
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Tiny safe renderer: ``` blocks, `inline`, **bold**, newlines. Never uses innerHTML. */
export function RichText({ text, className }: { text: string; className?: string }) {
  const parts = text.split(/```[^\n]*\n?/);
  // odd indexes are inside fences
  const nodes = parts.map((part, idx) => {
    if (idx % 2 === 1) {
      return (
        <pre
          key={idx}
          className="my-2 overflow-x-auto rounded-xl border border-[#2f3336] bg-[#0b0b0b] p-3 font-mono text-[13px] leading-relaxed"
        >
          {part.replace(/\n$/, "")}
        </pre>
      );
    }
    const lines = part.split("\n");
    return (
      <Fragment key={idx}>
        {lines.map((ln, li) => (
          <Fragment key={li}>
            {inline(ln, `${idx}-${li}`)}
            {li < lines.length - 1 && <br />}
          </Fragment>
        ))}
      </Fragment>
    );
  });
  return <div className={className ?? "break-words"}>{nodes}</div>;
}
