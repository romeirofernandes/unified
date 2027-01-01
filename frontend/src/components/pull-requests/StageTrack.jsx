import { motion as Motion, useReducedMotion } from "motion/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon, Cancel01Icon, CodeIcon, GitPullRequestIcon, Mail01Icon, MinusSignIcon, Rocket01Icon, Search01Icon, Tick02Icon, ViewIcon } from "@hugeicons/core-free-icons";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip } from "@/components/ui/tooltip";

const icons = { scope: Search01Icon, patch: CodeIcon, pr: GitPullRequestIcon, review: ViewIcon, ship: Rocket01Icon, notify: Mail01Icon };
const marks = { complete: Tick02Icon, failed: Alert02Icon, stopped: Cancel01Icon, skipped: MinusSignIcon };
const words = { waiting: "Not started", active: "Now", complete: "Done", failed: "Needs attention", stopped: "Stopped", skipped: "Skipped" };
const looks = {
  complete: "bg-[color-mix(in_oklab,var(--fluid-accent)_14%,var(--card))] text-fluid-accent",
  active: "bg-primary text-primary-foreground shadow-[0_0_0_4px_color-mix(in_oklab,var(--fluid-accent)_16%,transparent)]",
  failed: "bg-destructive-light text-destructive shadow-[0_0_0_1px_var(--destructive)]",
  stopped: "bg-muted text-foreground",
  skipped: "bg-card text-muted-foreground shadow-[0_0_0_1px_var(--border)]",
  waiting: "bg-card text-muted-foreground shadow-[0_0_0_1px_var(--border)]",
};

/** Where the fix is, left to right. Each step opens its own log. */
export default function StageTrack({ stages, working, onSelect }) {
  const reduced = useReducedMotion();
  return <ol aria-label="Progress" className="grid grid-cols-6">
    {stages.map((stage, index) => {
      const reached = stage.state !== "waiting" && stage.state !== "skipped";
      return <li key={stage.id} aria-current={stage.state === "active" ? "step" : undefined} className="relative flex justify-center">
        {index > 0 && <span aria-hidden="true" className="absolute top-3.5 end-[calc(50%+22px)] h-px w-[calc(100%-44px)] bg-border"><Motion.span className="absolute inset-0 origin-left bg-fluid-accent rtl:origin-right" initial={false} animate={{ scaleX: reached ? 1 : 0 }} transition={reduced ? { duration: 0 } : { type: "spring", visualDuration: 0.5, bounce: 0 }} /></span>}
        <Tooltip content={`${stage.label}. ${words[stage.state]}`}>
          <button type="button" aria-label={`${stage.label}: ${words[stage.state]}. Show activity`} onClick={() => onSelect(stage.id)} className="group relative flex flex-col items-center gap-2 rounded-lg outline-none">
            <span className={`grid size-7 place-items-center rounded-full transition-[background-color,box-shadow,color] duration-300 group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-ring ${looks[stage.state]}`}>
              {stage.state === "active" && working ? <Spinner className="size-3.5" /> : <HugeiconsIcon icon={marks[stage.state] || icons[stage.id]} size={14} strokeWidth={stage.state === "complete" ? 2.2 : 1.8} aria-hidden="true" />}
            </span>
            <span className={`text-xs leading-4 transition-colors group-hover:text-foreground ${["active", "failed", "stopped"].includes(stage.state) ? "font-medium text-foreground" : "text-muted-foreground max-sm:sr-only"}`}>{stage.short}</span>
          </button>
        </Tooltip>
      </li>;
    })}
  </ol>;
}
