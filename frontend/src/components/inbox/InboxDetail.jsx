import { useEffect, useRef } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, ArrowLeft02Icon, ArrowUp01Icon } from "@hugeicons/core-free-icons";
import IssueTags from "@/components/feedback/IssueTags";
import FormField from "@/components/shared/FormField";
import { Checkbox } from "@/components/motion/checkbox";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { inboxResponse, outcomeLabels, savedOutcome, stateOf } from "@/lib/inbox";
import OutcomeActions, { KeyHint, OutcomeIcon } from "./OutcomeActions";

const dateFormat = new Intl.DateTimeFormat(undefined, { month: "long", day: "numeric", year: "numeric" });

function MoveButton({ label, keys, icon, onClick, disabled }) {
  return <Tooltip content={<KeyHint keys={keys}>{label}</KeyHint>}>
    <Button variant="ghost" size="icon" aria-label={label} disabled={disabled} onClick={onClick}><HugeiconsIcon icon={icon} size={18} strokeWidth={1.6} aria-hidden="true" /></Button>
  </Tooltip>;
}

export default function InboxDetail({ item, fields, projectId, form, onEdit, onChoose, onSave, onBack, onMove, first, last }) {
  const scroller = useRef(null);
  useEffect(() => { if (scroller.current) scroller.current.scrollTop = 0; }, [item._id]);
  const { primary, facts, timestamp } = inboxResponse(item, fields);
  const state = stateOf(item);
  const saved = savedOutcome(item);
  const changed = state !== "open" && (form.note.trim() !== saved.note || form.owner.trim() !== saved.owner);
  const replied = item.outcome?.notifiedAt;
  return <>
    <header className="flex min-h-12 shrink-0 items-center gap-2 border-b border-border px-2 lg:ps-8">
      <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Back to responses" onClick={onBack}><HugeiconsIcon icon={ArrowLeft02Icon} size={18} strokeWidth={1.6} aria-hidden="true" /></Button>
      <p className="min-w-0 flex-1 text-xs tabular-nums text-muted-foreground">{timestamp > 0 ? <time dateTime={new Date(timestamp).toISOString()}>{dateFormat.format(timestamp)}</time> : "Date unavailable"}</p>
      <div className="flex shrink-0">
        <MoveButton label="Previous response" keys="K" icon={ArrowUp01Icon} disabled={first} onClick={() => onMove(-1)} />
        <MoveButton label="Next response" keys="J" icon={ArrowDown01Icon} disabled={last} onClick={() => onMove(1)} />
      </div>
    </header>
    <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-7 lg:px-8 lg:py-10">
      <div className="max-w-2xl space-y-8">
        <div className="space-y-3">
          {primary ? <>
            <p className="text-xs text-muted-foreground">{primary.label}</p>
            <blockquote className="whitespace-pre-wrap break-words font-[family-name:var(--font-geist-serif-regular)] text-[26px] leading-[1.4] tracking-[-0.01em] text-pretty lg:text-[32px]">{primary.value}</blockquote>
          </> : <p className="text-sm text-muted-foreground">This response has no answers.</p>}
        </div>
        {facts.length > 0 && <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">{facts.map((answer) => <div key={answer.id} className="min-w-0 space-y-1"><dt className="text-xs text-muted-foreground">{answer.label}</dt><dd className="whitespace-pre-wrap break-words text-sm leading-6">{answer.value}</dd></div>)}</dl>}
        {item.issues?.length > 0 && <div className="space-y-2"><p className="text-xs text-muted-foreground">Linked issues</p><IssueTags issues={item.issues} projectId={projectId} /></div>}
        <div className="space-y-5 border-t border-border pt-7">
          {state !== "open" && <div className="flex flex-wrap items-center gap-2 text-sm">
            <OutcomeIcon state={state} /><span>{outcomeLabels[state]}</span>
            <span className="text-muted-foreground">{dateFormat.format(new Date(item.outcome.decidedAt))}{replied ? `. Reply sent ${dateFormat.format(new Date(replied))}` : ""}</span>
            <Button variant="ghost" className="ms-auto" onClick={() => onChoose("open")}>Reopen</Button>
          </div>}
          <FormField label="Owner" maxLength={80} autoComplete="off" value={form.owner} onChange={(event) => onEdit({ owner: event.target.value })} className="sm:max-w-xs" />
          <FormField as="textarea" label="Note" rows={3} maxLength={1000} value={form.note} onChange={(event) => onEdit({ note: event.target.value })} />
          {item.canReply && !replied && <Checkbox checked={form.send} onCheckedChange={(send) => onEdit({ send })} label="Send this reply" description="Choosing Fixed emails your note to the reporter. An email can’t be unsent." />}
        </div>
      </div>
    </div>
    <footer className="flex shrink-0 flex-wrap items-center gap-3 border-t border-border px-5 py-4 lg:px-8">
      <OutcomeActions current={state} sending={form.send} onChoose={onChoose} />
      {changed && !form.send && <Button onClick={onSave}>Save changes</Button>}
    </footer>
  </>;
}
