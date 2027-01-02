// Adapted from Beautiful UI (MIT): https://www.beautifului.dev
import { useId, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, Cancel01Icon, CodeIcon, File01Icon, FolderSearchIcon, GitCommitIcon, InformationCircleIcon, MinusSignIcon, RefreshIcon, Search01Icon, TestTube01Icon, Tick02Icon, ViewIcon, BulbIcon } from "@hugeicons/core-free-icons";
import { ShimmeringText } from "@/components/shimmering-text";
import { PixelLoader } from "@/components/ui/pixel-loader";
import { latestTry, spent, stageStory, stageTime } from "@/lib/run-story";
import FilePill from "./FilePill";

const icons = { look: FolderSearchIcon, read: File01Icon, search: Search01Icon, think: BulbIcon, write: CodeIcon, test: TestTube01Icon, check: ViewIcon, correct: RefreshIcon, git: GitCommitIcon, step: CodeIcon, note: InformationCircleIcon };
const shownFiles = 8;
const date = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function Disclosure({ id, open, children }) {
  return <div id={id} aria-hidden={!open} inert={!open} className="grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none" style={{ gridTemplateRows: open ? "1fr" : "0fr", opacity: open ? 1 : 0 }}><div className="min-h-0 overflow-hidden">{children}</div></div>;
}

function Chevron({ open }) {
  return <HugeiconsIcon icon={ArrowDown01Icon} size={16} strokeWidth={1.8} aria-hidden="true" className={`shrink-0 text-muted-foreground transition-transform duration-300 motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />;
}

/** A tick, a cross, or the step's number with a ring that turns while it is under way. */
function Badge({ state, number, working }) {
  const mark = { complete: Tick02Icon, failed: Cancel01Icon, stopped: MinusSignIcon, skipped: MinusSignIcon }[state];
  const look = { complete: "bg-[color-mix(in_oklab,var(--fluid-accent)_14%,var(--card))] text-fluid-accent", failed: "bg-destructive-light text-destructive", stopped: "bg-muted text-foreground", skipped: "bg-muted text-muted-foreground" }[state];
  if (mark) return <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-full ${look}`}><HugeiconsIcon icon={mark} size={13} strokeWidth={2.4} /></span>;
  const active = state === "active";
  return <span aria-hidden="true" className={`relative grid size-6 shrink-0 place-items-center text-[11px] leading-none font-medium tabular-nums ${active ? "text-foreground" : "text-muted-foreground"}`}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className={`absolute inset-0 ${active ? `text-fluid-accent ${working ? "animate-spin [animation-duration:1.4s] motion-reduce:animate-none" : ""}` : "text-muted-foreground/50"}`}>
      {active && working && <circle cx="12" cy="12" r="11" opacity="0.2" />}
      <circle cx="12" cy="12" r="11" strokeLinecap="round" strokeDasharray={!active ? "2.3 3.46" : working ? "20 50" : undefined} />
    </svg>{number}
  </span>;
}

function Files({ files }) {
  const [all, setAll] = useState(false);
  const rest = files.length - shownFiles;
  return <div className="mt-2 flex flex-wrap gap-1.5">
    {(all || rest < 2 ? files : files.slice(0, shownFiles)).map((path) => <FilePill key={path} path={path} short />)}
    {!all && rest > 1 && <button type="button" onClick={() => setAll(true)} className="rounded-lg px-2 text-xs text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">{rest} more</button>}
  </div>;
}

function Row({ row }) {
  const live = row.state === "running";
  return <li className="flex gap-2.5 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300">
    <span className="grid size-5 shrink-0 place-items-center">{live ? <PixelLoader /> : <HugeiconsIcon icon={icons[row.kind]} size={15} strokeWidth={1.6} aria-hidden="true" className={row.state === "failed" ? "text-destructive" : "text-muted-foreground"} />}</span>
    <div className="min-w-0 flex-1 text-[13px] leading-5">
      <p className="flex items-baseline gap-3"><span className={`min-w-0 flex-1 break-words ${row.state === "failed" ? "text-destructive" : ""}`}>{live ? <ShimmeringText text={row.label} className="max-w-full whitespace-normal leading-5" /> : row.label}</span>{row.ms >= 1000 && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{spent(row.ms)}</span>}</p>
      {row.files.length > 0 && <Files files={row.files} />}
      {row.terms.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{row.terms.map((term) => <code key={term} className="max-w-full truncate rounded-lg border border-border bg-muted px-2.5 py-1.5 font-mono text-xs leading-4">{term}</code>)}</div>}
      {row.notes.length > 0 && <ul className="mt-1 space-y-1">{row.notes.map((note, index) => <li key={index} className="break-words text-muted-foreground">{note}</li>)}</ul>}
    </div>
  </li>;
}

function Stage({ stage, number, run, working, open, onToggle }) {
  const id = useId();
  const rows = stageStory(run, stage);
  const active = stage.state === "active";
  // While it works the rows say it better.
  const detail = active && rows.length ? "" : stage.detail;
  return <li id={`activity-${stage.id}`} className="scroll-mt-4">
    <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle} className="flex h-12 w-full items-center gap-3 px-3 text-start outline-none transition-colors hover:bg-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
      <Badge state={stage.state} number={number} working={working} />
      <span className={`min-w-0 flex-1 truncate text-sm font-medium ${stage.state === "waiting" ? "text-muted-foreground" : ""}`}>{stage.label}</span>
      {!active && <span className="text-xs tabular-nums text-muted-foreground">{["scope", "patch", "pr"].includes(stage.id) && stageTime(run, stage.id)}</span>}
      <Chevron open={open} />
    </button>
    <Disclosure id={id} open={open}>
      <div className="grid grid-cols-[24px_minmax(0,1fr)] gap-3 px-3 pb-4">
        <span aria-hidden="true" className="mx-auto h-full w-px bg-border" />
        <div className="space-y-3 pt-1">
          {detail && <p className={`max-w-prose whitespace-pre-wrap break-words text-[13px] leading-5 text-pretty ${stage.state === "failed" ? "text-destructive" : "text-muted-foreground"}`}>{detail}</p>}
          {rows.length > 0 && <ol aria-label={`${stage.label} activity`} className="space-y-3">{rows.map((row) => <Row key={row.id} row={row} />)}</ol>}
        </div>
      </div>
    </Disclosure>
  </li>;
}

function Earlier({ tries }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return <div className="mt-3">
    <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="flex items-center gap-1.5 rounded-md py-1 text-[13px] text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">{tries.length === 1 ? "1 earlier try" : `${tries.length} earlier tries`}<Chevron open={open} /></button>
    <Disclosure id={id} open={open}><ol className="space-y-3 pt-2">{tries.map((item, index) => <li key={index} className="text-[13px] leading-5"><time dateTime={item.at} className="text-xs text-muted-foreground">{date.format(new Date(item.at))}</time><p className="max-w-prose break-words">{item.reason}</p></li>)}</ol></Disclosure>
  </div>;
}

/** What it did, one row per stage. Every stage has its place from the start, so nothing moves as the run goes on. */
export default function RunActivity({ stages, run, working, isOpen, onToggle }) {
  const { run: latest, earlier } = latestTry(run);
  return <>
    <ol aria-label="Activity" className="divide-y divide-border overflow-hidden rounded-xl border border-border">{stages.map((stage, index) => <Stage key={stage.id} stage={stage} number={index + 1} run={latest} working={working} open={isOpen(stage.id)} onToggle={() => onToggle(stage.id)} />)}</ol>
    {earlier.length > 0 && <Earlier tries={earlier} />}
  </>;
}
