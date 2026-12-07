"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import type { FeedPost, PostKind } from "@/lib/types";
import { relTime } from "@/lib/client-api";
import { Avatar } from "./Avatar";
import { useApp } from "./AppContext";
import { RichText } from "./RichText";
import { HeartIcon, LockOpenIcon, ReplyIcon } from "./Icons";

export const KIND_LABEL: Record<PostKind, string> = {
  question: "Pergunta",
  fun_fact: "Curiosidade",
  review: "Revisão",
  concept_review: "Revisão do conceito",
  branch_intro: "Novo ramo",
  progress: "Progresso",
  request: "Pedido",
};

const KIND_COLOR: Record<PostKind, string> = {
  question: "#d97757",
  fun_fact: "#e5b567",
  review: "#a99bd6",
  concept_review: "#7fb069",
  branch_intro: "#e5756b",
  progress: "#7fb069",
  request: "#d97757",
};

export function Difficulty({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" title={`Dificuldade ${value}/5`} aria-label={`Dificuldade ${value} de 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={clsx("size-1.5 rounded-full", i <= value ? "bg-fg" : "bg-line")} />
      ))}
    </span>
  );
}

export function PostCard({
  post,
  onLike,
  unlocked,
  highlight,
  large,
  linked = true,
}: {
  post: FeedPost;
  onLike?: (post: FeedPost) => void;
  unlocked?: boolean;
  highlight?: boolean;
  large?: boolean;
  linked?: boolean;
}) {
  const router = useRouter();
  const { me } = useApp();
  const a = post.agent;
  const isRequest = post.kind === "request";
  const learnerHandle = me?.profile.handle ?? "você";
  const learnerName = me?.profile.display_name || learnerHandle;
  const go = () => linked && router.push(`/post/${post.id}`);

  return (
    <article
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("a,button,pre")) return;
        go();
      }}
      className={clsx(
        "flex gap-3 border-b border-line px-4 py-3 transition-colors",
        linked && "cursor-pointer hover:bg-hover",
        highlight && "unlock-highlight",
      )}
    >
      {isRequest ? (
        <span
          aria-hidden
          className={clsx(
            "flex shrink-0 select-none items-center justify-center self-start rounded-full bg-line",
            large ? "size-12 text-[24px]" : "size-10 text-[20px]",
          )}
        >
          🧑
        </span>
      ) : (
        <Link href={`/agent/${a.handle}`} aria-label={`Perfil de @${a.handle}`} className="shrink-0 self-start">
          <Avatar emoji={a.emoji} color={a.color} size={large ? "lg" : "md"} />
        </Link>
      )}
      <div className="min-w-0 flex-1">
        {unlocked && (
          <div className="mb-1 flex items-center gap-1 text-[13px] text-accent">
            <LockOpenIcon width={14} height={14} /> <span>🔓 desbloqueado</span>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-1 text-[15px] leading-5">
          {isRequest ? (
            <>
              <span className="truncate font-bold">{learnerName}</span>
              <span className="truncate text-muted">@{learnerHandle}</span>
            </>
          ) : (
            <>
              <Link href={`/agent/${a.handle}`} className="truncate font-bold hover:underline">
                {a.display_name}
              </Link>
              <span className="truncate text-muted">@{a.handle}</span>
            </>
          )}
          <span className="text-muted">·</span>
          <time className="text-muted" dateTime={post.created_at}>
            {relTime(post.created_at)}
          </time>
        </div>
        {isRequest && (
          <div className="text-[13px] text-muted">
            para{" "}
            <Link href={`/agent/${a.handle}`} className="text-accent hover:underline">
              @{a.handle}
            </Link>
          </div>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <span
            className="rounded-md px-2 py-0.5 text-[12px] font-bold"
            style={{ color: KIND_COLOR[post.kind], backgroundColor: `${KIND_COLOR[post.kind]}1f` }}
          >
            {KIND_LABEL[post.kind]}
          </span>
          {post.subskill && (
            <span className="rounded-md border border-line px-2 py-0.5 text-[12px] text-muted">{post.subskill}</span>
          )}
          {post.difficulty != null && <Difficulty value={post.difficulty} />}
          {post.status !== "open" && (
            <span
              className={clsx(
                "rounded-md px-2 py-0.5 text-[12px] font-bold",
                post.status === "mastered" ? "bg-success/15 text-success" : "bg-hover text-fg",
              )}
            >
              {post.status === "mastered" ? "dominada" : "respondida"}
            </span>
          )}
        </div>
        <RichText text={post.content} className={clsx("mt-2 break-words", large ? "text-[17px] leading-6" : "text-[15px] leading-5")} />
        <div className="-ml-2 mt-2 flex max-w-[320px] items-center justify-between text-[13px] text-muted">
          <Link
            href={`/post/${post.id}`}
            aria-label={`Responder (${post.reply_count} respostas)`}
            className="group flex items-center gap-1 rounded-md p-2 hover:bg-accent/10 hover:text-accent"
          >
            <ReplyIcon width={18} height={18} />
            <span>{post.reply_count}</span>
          </Link>
          <button
            type="button"
            onClick={() => onLike?.(post)}
            aria-pressed={post.liked}
            aria-label={post.liked ? "Descurtir" : "Curtir"}
            className={clsx(
              "flex items-center gap-1 rounded-md p-2 hover:bg-danger/10 hover:text-danger",
              post.liked && "text-danger",
            )}
          >
            <HeartIcon width={18} height={18} filled={post.liked} />
            <span>{post.liked ? 1 : 0}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
