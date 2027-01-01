import { useId } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon } from "@hugeicons/core-free-icons";
import { Spinner } from "@/components/ui/spinner";
import { stageEvents } from "@/lib/fix-pipeline";
import { traceTools } from "@/lib/trace-tools";

const colors = { failed: "bg-destructive", complete: "bg-fluid-accent", active: "bg-fluid-accent" };

function Disclosure({ id, open, children }) {
  return <div id={id} aria-hidden={!open} inert={!open} className="grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none" style={{ gridTemplateRows: open ? "1fr" : "0fr", opacity: open ? 1 : 0 }}><div className="min-h-0 overflow-hidden">{children}</div></div>;
}

function Stage({ stage, run, open, onToggle }) {
  const id = useId();
  const rows = traceTools(stageEvents(run, stage.id), stage.state);
  return <li>
    <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle} className="flex w-full items-center gap-3 rounded-lg py-3 text-start outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${colors[stage.state] || "bg-muted-foreground/50"}`} />
      <span className="min-w-0 flex-1 text-sm font-medium">{stage.label}</span>
      {rows.length > 0 && <span className="text-xs tabular-nums text-muted-foreground">{rows.length} {rows.length === 1 ? "step" : "steps"}</span>}
      <HugeiconsIcon icon={ArrowDown01Icon} size={16} strokeWidth={1.6} aria-hidden="true" className={`shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
    </button>
    <Disclosure id={id} open={open}>
      <div className="space-y-4 pb-5 ps-[18px]">
        <p className="whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">{stage.detail}</p>
        {rows.length > 0 && <ol aria-label={`${stage.label} activity`} className="space-y-3 border-s border-border ps-4">{rows.map((row) => <li key={row.key} className="text-[13px] leading-5">
          <p className="flex min-w-0 items-center gap-2">{row.state === "running" && <Spinner className="size-3 shrink-0 text-fluid-accent" />}<span className={`shrink-0 ${row.state === "failed" ? "text-destructive" : ""}`}>{row.label}</span><span className="min-w-0 truncate font-mono text-xs text-muted-foreground">{row.target}</span>{row.durationMs !== undefined && <span className="ms-auto shrink-0 text-xs tabular-nums text-muted-foreground">{(row.durationMs / 1000).toFixed(1)}s</span>}</p>
          <p className={`break-words ${row.state === "failed" ? "text-destructive" : "text-muted-foreground"}`}>{row.messages.at(-1)}</p>
        </li>)}</ol>}
      </div>
    </Disclosure>
  </li>;
}

/** Everything it did, grouped by step, for when someone wants to check. */
export default function RunActivity({ stages, run, openStage, onOpen }) {
  const started = stages.filter((stage) => stage.state !== "waiting" || stage.id === openStage);
  return <ol aria-label="Activity" className="-mt-3 divide-y divide-border">{started.map((stage) => <Stage key={stage.id} stage={stage} run={run} open={stage.id === openStage} onToggle={() => onOpen(stage.id === openStage ? null : stage.id)} />)}</ol>;
}
