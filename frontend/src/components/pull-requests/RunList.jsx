import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Settings01Icon } from "@hugeicons/core-free-icons";
import GithubMark from "@/components/shared/GithubMark";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { groupRuns, isReplaced, replacedLabel, runLabels } from "@/lib/pull-request-status";

const date = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

function Dot({ group, status }) {
  if (group === "working") return <Spinner className="size-3 shrink-0 text-fluid-accent" />;
  return <span aria-hidden="true" className={`mx-[3px] size-1.5 shrink-0 rounded-full ${group === "finished" ? status === "shipped" ? "bg-success" : "bg-muted-foreground/50" : ["failed", "needs_attention"].includes(status) ? "bg-destructive" : "bg-fluid-accent"}`} />;
}

export default function RunList({ runs, selectedId, explicit, composing, canCreate, connection, onRepository, onCreate, onSelect }) {
  const repository = <><GithubMark /><span className="truncate">{connection.repository}</span></>;
  return <>
    <div className="flex min-h-12 shrink-0 items-center justify-between gap-2 border-b border-border ps-2 pe-2">
      {onRepository ? <Button variant="ghost" className="min-w-0 shrink px-2.5" aria-label={`Repository settings, ${connection.repository}`} onClick={onRepository}><span className="flex min-w-0 items-center gap-2 font-normal">{repository}<HugeiconsIcon icon={Settings01Icon} size={14} strokeWidth={1.6} className="shrink-0 text-muted-foreground" aria-hidden="true" /></span></Button>
        : <p className="flex min-w-0 items-center gap-2 px-2.5 text-[13px]">{repository}</p>}
      {canCreate && <Button variant="secondary" size="compact" aria-pressed={composing} onClick={onCreate}><span className="inline-flex items-center gap-1.5"><HugeiconsIcon icon={Add01Icon} size={14} strokeWidth={1.8} aria-hidden="true" />New fix</span></Button>}
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      {!runs.length && <p className="px-5 py-4 text-[13px] leading-5 text-muted-foreground">Your fixes will be listed here.</p>}
      {groupRuns(runs).map((group) => <section key={group.id} aria-labelledby={`runs-${group.id}`}>
        <h2 id={`runs-${group.id}`} className="px-5 pt-4 pb-1.5 text-xs font-normal text-muted-foreground">{group.label}</h2>
        <ul>{group.runs.map((run) => {
          const selected = run._id === selectedId;
          return <li key={run._id}><button type="button" aria-current={selected ? "true" : undefined} onClick={() => onSelect(run._id)} className={`w-full px-5 py-3 text-start outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${selected ? explicit ? "bg-active shadow-[inset_2px_0_0_var(--ring)]" : "hover:bg-hover lg:bg-active lg:shadow-[inset_2px_0_0_var(--ring)]" : "hover:bg-hover"}`}>
            <span className="line-clamp-2 break-words text-[13px] leading-5">{run.issue.title}</span>
            <span className="mt-1 flex min-w-0 items-center gap-1.5 text-xs leading-4 text-muted-foreground"><Dot group={group.id} status={run.status} /><span className="truncate">{isReplaced(run, runs) ? replacedLabel : runLabels[run.status] || run.status}</span><time dateTime={run.createdAt} className="ms-auto shrink-0 tabular-nums">{date.format(new Date(run.createdAt))}</time></span>
          </button></li>;
        })}</ul>
      </section>)}
    </div>
  </>;
}
