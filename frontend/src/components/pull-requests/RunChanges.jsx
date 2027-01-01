import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { CancelCircleIcon, CheckmarkCircle02Icon, CircleIcon } from "@hugeicons/core-free-icons";
import { Spinner } from "@/components/ui/spinner";
import { patchRows } from "@/lib/patch-diff";
import CodeBlock from "./CodeBlock";
import FileLogo from "./FileLogo";
import FilePill from "./FilePill";

const icons = { complete: [CheckmarkCircle02Icon, "text-success", "Done"], failed: [CancelCircleIcon, "text-destructive", "Failed"], waiting: [CircleIcon, "text-muted-foreground", "Waiting"] };

// A bigger fix is a list of small ones, each with its own commit.
function Steps({ steps, repository }) {
  return <ol aria-label="Steps" className="space-y-3">{steps.map((step, index) => {
    const [icon, color, label] = icons[step.status] || icons.waiting;
    return <li key={index} className="flex gap-2.5 text-sm leading-6">
      <span className="mt-1 shrink-0">{step.status === "working" ? <Spinner className="text-fluid-accent" /> : <HugeiconsIcon icon={icon} size={16} strokeWidth={1.7} className={color} aria-hidden="true" />}<span className="sr-only">{step.status === "working" ? "Working" : label}</span></span>
      <div className="min-w-0 flex-1"><p className={`break-words ${step.status === "waiting" ? "text-muted-foreground" : ""}`}>{step.title}</p>{step.status === "failed" && step.reason && <p className="break-words text-[13px] leading-5 text-destructive">{step.reason}</p>}</div>
      {step.commitSha && repository && <a className="shrink-0 rounded-sm font-mono text-xs leading-6 text-muted-foreground outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring" href={`https://github.com/${repository}/commit/${step.commitSha}`} target="_blank" rel="noreferrer" aria-label={`Commit ${step.commitSha.slice(0, 7)} on GitHub`}>{step.commitSha.slice(0, 7)}</a>}
    </li>;
  })}</ol>;
}

function Patch({ edits }) {
  const [open, setOpen] = useState(0);
  const shown = edits[open] || edits[0];
  return <div className="space-y-3">
    {edits.length > 1 && <div role="group" aria-label="Changed files" className="flex flex-wrap gap-1.5">{edits.map((edit, index) => {
      const rows = patchRows(edit.before, edit.after);
      return <button key={index} type="button" aria-pressed={edit === shown} onClick={() => setOpen(index)} className={`flex h-8 max-w-full items-center gap-2 rounded-lg px-2.5 font-mono text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${edit === shown ? "bg-active text-foreground" : "text-muted-foreground hover:bg-hover hover:text-foreground"}`}>
        <FileLogo path={edit.path} /><span className="truncate">{edit.path.split("/").at(-1)}</span>
        <span className="shrink-0 tabular-nums"><span className="text-success">+{rows.filter((row) => row.type === "add").length}</span> <span className="text-destructive">−{rows.filter((row) => row.type === "del").length}</span></span>
      </button>;
    })}</div>}
    <CodeBlock key={edits.indexOf(shown)} filename={shown.path} before={shown.before} after={shown.after} />
  </div>;
}

export default function RunChanges({ run }) {
  const edits = run.patch || [];
  const steps = run.steps || [];
  const reading = !edits.length && run.files?.length > 0;
  if (!edits.length && steps.length < 2 && !reading) return <p className="text-sm leading-6 text-muted-foreground">No code has changed yet.</p>;
  return <div className="space-y-6">
    {steps.length > 1 && <Steps steps={steps} repository={run.repository} />}
    {edits.length > 0 && <Patch edits={edits} />}
    {reading && <div className="space-y-3"><p className="text-sm leading-6 text-muted-foreground">No code has changed yet. These are the files it read.</p><div className="flex flex-wrap gap-1.5">{run.files.map((file) => <FilePill key={file.path} path={file.path} />)}</div></div>}
    {run.baseSha && <p className="break-all text-xs text-muted-foreground">Based on {run.baseBranch} at <span className="font-mono">{run.baseSha.slice(0, 7)}</span></p>}
  </div>;
}
