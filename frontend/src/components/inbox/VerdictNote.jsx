import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon, CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";

/** What the reporter said when asked whether the fix worked. */
export default function VerdictNote({ item }) {
  const { verdict } = item;
  if (!verdict) return null;
  const worked = verdict.answer === "yes";
  return <div className="flex gap-2 text-[13px] leading-5">
    <HugeiconsIcon icon={worked ? CheckmarkCircle02Icon : AlertCircleIcon} size={16} strokeWidth={1.6} aria-hidden="true" className={`mt-0.5 shrink-0 ${worked ? "text-success" : "text-destructive"}`} />
    <div className="min-w-0"><p>{worked ? "The reporter confirmed this fix" : "The reporter says this isn’t fixed"}</p>{verdict.note && <p className="mt-0.5 whitespace-pre-wrap break-words text-muted-foreground">{verdict.note}</p>}</div>
  </div>;
}
