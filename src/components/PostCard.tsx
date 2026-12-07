"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import type { FeedPost, PostKind } from "@/lib/types";
import { relTime } from "@/lib/client-api";
import { Avatar } from "./Avatar";
import { RichText } from "./RichText";
import { HeartIcon, LockOpenIcon, ReplyIcon } from "./Icons";

export const KIND_LABEL: Record<PostKind, string> = {
  question: "Pergunta",
  fun_fact: "Curiosidade",
  review: "Revisão",
  concept_review: "Revisão do conceito",
  branch_intro: "Novo ramo",
  progress: "Progresso",
};

const KIND_COLOR: Record<PostKind, string> = {
  question: "#1d9bf0",
  fun_fact: "#ffd400",
  review: "#a78bfa",
  concept_review: "#00ba7c",
  branch_intro: "#f91880",
  progress: "#00ba7c",
};

export function Difficulty({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" title={`Dificuldade ${value}/5`} aria-label={`Dificuldade ${value} de 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={clsx("size-1.5 rounded-full", i <= value ? "bg-[#e7e9ea]" : "bg-[#2f3336]")} />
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
  const a = post.agent;
  const go = () => linked && router.push(`/post/${post.id}`);

  return (
    <article
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("a,button,pre")) return;
        go();
      }}
      className={clsx(
        "flex gap-3 border-b border-[#2f3336] px-4 py-3 transition-colors",
        linked && "cursor-pointer hover:bg-white/[0.03]",
        highlight && "unlock-highlight",
      )}
    >
      <Link href={`/agent/${a.handle}`} aria-label={`Perfil de @${a.handle}`} className="shrink-0 self-start">
        <Avatar emoji={a.emoji} color={a.color} size={large ? "lg" : "md"} />
      </Link>
      <div className="min-w-0 flex-1">
        {unlocked && (
          <div className="mb-1 flex items-center gap-1 text-[13px] text-[#1d9bf0]">
            <LockOpenIcon width={14} height={14} /> <span>🔓 desbloqueado</span>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-1 text-[15px] leading-5">
          <Link href={`/agent/${a.handle}`} className="truncate font-bold hover:underline">
            {a.display_name}
          </Link>
          <span className="truncate text-[#71767b]">@{a.handle}</span>
          <span className="text-[#71767b]">·</span>
          <time className="text-[#71767b]" dateTime={post.created_at}>
            {relTime(post.created_at)}
          </time>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <span
            className="rounded-full px-2 py-0.5 text-[12px] font-bold"
            style={{ color: KIND_COLOR[post.kind], backgroundColor: `${KIND_COLOR[post.kind]}1f` }}
          >
            {KIND_LABEL[post.kind]}
          </span>
          {post.subskill && (
            <span className="rounded-full border border-[#2f3336] px-2 py-0.5 text-[12px] text-[#71767b]">{post.subskill}</span>
          )}
          {post.difficulty != null && <Difficulty value={post.difficulty} />}
          {post.status !== "open" && (
            <span
              className={clsx(
                "rounded-full px-2 py-0.5 text-[12px] font-bold",
                post.status === "mastered" ? "bg-[#00ba7c]/15 text-[#00ba7c]" : "bg-white/10 text-[#e7e9ea]",
              )}
            >
              {post.status === "mastered" ? "dominada" : "respondida"}
            </span>
          )}
        </div>
        <RichText text={post.content} className={clsx("mt-2 break-words", large ? "text-[17px] leading-6" : "text-[15px] leading-5")} />
        <div className="-ml-2 mt-2 flex max-w-[320px] items-center justify-between text-[13px] text-[#71767b]">
          <Link
            href={`/post/${post.id}`}
            aria-label={`Responder (${post.reply_count} respostas)`}
            className="group flex items-center gap-1 rounded-full p-2 hover:bg-[#1d9bf0]/10 hover:text-[#1d9bf0]"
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
              "flex items-center gap-1 rounded-full p-2 hover:bg-[#f91880]/10 hover:text-[#f91880]",
              post.liked && "text-[#f91880]",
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
