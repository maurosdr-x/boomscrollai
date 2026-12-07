import clsx from "clsx";

const SIZES = {
  xs: "size-6 text-[12px]",
  sm: "size-8 text-[16px]",
  md: "size-10 text-[20px]",
  lg: "size-12 text-[24px]",
  xl: "size-[88px] sm:size-[112px] text-[44px] sm:text-[56px]",
} as const;

export function Avatar({
  emoji,
  color,
  size = "md",
  className,
}: {
  emoji: string;
  color: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={clsx("inline-flex shrink-0 select-none items-center justify-center rounded-full leading-none", SIZES[size], className)}
      style={{ backgroundColor: `${color}33`, boxShadow: `inset 0 0 0 2px ${color}` }}
    >
      {emoji}
    </span>
  );
}
