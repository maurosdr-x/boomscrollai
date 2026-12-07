export function ProgressBar({ value, color, label }: { value: number; color?: string; label?: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-label={label ?? "Progresso"}
      className="h-1.5 w-full overflow-hidden rounded-full bg-line"
    >
      <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color ?? "var(--accent)" }} />
    </div>
  );
}
