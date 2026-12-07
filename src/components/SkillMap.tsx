import Link from "next/link";
import { LEVEL_LABELS, type SkillNode } from "@/lib/types";
import { BranchIcon } from "./Icons";

const LEVEL_COLORS = ["#6b6a63", "#9c9a92", "#d97757", "#e5b567", "#7fb069", "#e5756b"];

export function SkillMap({
  nodes,
  focus,
  color,
  branchHandles,
  compact,
}: {
  nodes: SkillNode[];
  focus?: string | null;
  color?: string;
  /** map of branched_agent_id -> handle, to link branch icons */
  branchHandles?: Record<string, string>;
  compact?: boolean;
}) {
  if (!nodes.length) return <p className="p-4 text-[15px] text-muted">Nenhuma subhabilidade ainda.</p>;
  return (
    <ul className={compact ? "space-y-3" : "divide-y divide-line"}>
      {nodes.map((n) => {
        const isFocus = focus === n.id;
        const handle = n.branched_agent_id ? branchHandles?.[n.branched_agent_id] : undefined;
        return (
          <li key={n.id} className={compact ? "" : "px-4 py-3"}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                {isFocus && (
                  <span
                    title="Foco atual"
                    aria-label="Foco atual"
                    className="rounded-md bg-accent/20 px-2 py-0.5 text-[11px] font-bold text-accent"
                  >
                    foco
                  </span>
                )}
                <span className="truncate text-[15px] font-bold">{n.name}</span>
                {n.branched_agent_id &&
                  (handle ? (
                    <Link href={`/agent/${handle}`} aria-label={`Ramo @${handle}`} title={`Ramo @${handle}`} className="text-accent">
                      <BranchIcon width={16} height={16} />
                    </Link>
                  ) : (
                    <span title="Ramo criado" className="text-accent">
                      <BranchIcon width={16} height={16} />
                    </span>
                  ))}
              </div>
              <span className="shrink-0 text-[13px] text-muted">
                {n.level}/5 · {LEVEL_LABELS[n.level]}
              </span>
            </div>
            <div
              className="mt-2 flex gap-1"
              role="meter"
              aria-valuemin={0}
              aria-valuemax={5}
              aria-valuenow={n.level}
              aria-label={`${n.name}: nível ${n.level} de 5`}
            >
              {[1, 2, 3, 4, 5].map((i) => (
                <span
                  key={i}
                  className="h-2 flex-1 rounded-full"
                  style={{ backgroundColor: i <= n.level ? (color ?? LEVEL_COLORS[n.level]) : "var(--line)" }}
                />
              ))}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
