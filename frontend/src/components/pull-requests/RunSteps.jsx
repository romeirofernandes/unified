import { HugeiconsIcon } from "@hugeicons/react";
import { CancelCircleIcon, CheckmarkCircle02Icon, CircleIcon } from "@hugeicons/core-free-icons";
import { Spinner } from "@/components/ui/spinner";
import FilePill from "./FilePill";

const icons = { complete: [CheckmarkCircle02Icon, "text-success", "Done"], failed: [CancelCircleIcon, "text-destructive", "Failed"], waiting: [CircleIcon, "text-muted-foreground", "Waiting"] };

/** A bigger fix is a list of small ones, each with its own commit. */
export default function RunSteps({ steps = [], repository }) {
  if (steps.length < 2) return null;
  const done = steps.filter((step) => step.status === "complete").length;
  return <section aria-labelledby="run-steps" className="border-t border-border p-5 sm:px-6">
    <div className="flex items-baseline justify-between gap-4"><h3 id="run-steps" className="text-sm font-medium">Steps</h3><p className="text-xs tabular-nums text-muted-foreground">{done} of {steps.length} done</p></div>
    <ol className="mt-4 space-y-5">{steps.map((step, index) => {
      const [icon, color, label] = icons[step.status] || icons.waiting;
      return <li key={index} className="flex gap-3">
        <span className="mt-1 shrink-0">{step.status === "working" ? <Spinner /> : <HugeiconsIcon icon={icon} size={16} strokeWidth={1.7} className={color} aria-hidden="true" />}<span className="sr-only">{step.status === "working" ? "Working" : label}</span></span>
        <div className="min-w-0 flex-1 space-y-2">
          <p className={`break-words text-sm leading-6 ${step.status === "waiting" ? "text-muted-foreground" : ""}`}>{step.title}{step.commitSha && repository && <a className="ms-2 rounded-sm font-mono text-xs text-muted-foreground underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring" href={`https://github.com/${repository}/commit/${step.commitSha}`} target="_blank" rel="noreferrer">{step.commitSha.slice(0, 7)}</a>}</p>
          {step.status === "failed" && step.reason && <p className="break-words text-[13px] leading-5 text-destructive">{step.reason}</p>}
          {step.files?.length > 0 && <div className="flex flex-wrap gap-1.5">{step.files.map((path) => <FilePill key={path} path={path} />)}</div>}
        </div>
      </li>;
    })}</ol>
  </section>;
}
