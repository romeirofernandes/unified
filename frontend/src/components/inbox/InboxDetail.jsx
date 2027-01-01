import { useEffect, useRef } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, ArrowLeft02Icon, ArrowUp01Icon } from "@hugeicons/core-free-icons";
import IssueTags from "@/components/feedback/IssueTags";
import FormField from "@/components/shared/FormField";
import { Checkbox } from "@/components/motion/checkbox";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { inboxResponse, outcomeLabels, savedOutcome, stateOf } from "@/lib/inbox";
import { Select, SelectTrigger, SelectContent, SelectItem } from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import { useApiResource } from "@/hooks/use-api-resource";
import { daysUntil, dueText, fromDay, toDay } from "@/lib/duration";
import Pins from "./Pins";
import Proposal from "./Proposal";
import ReportContext from "./ReportContext";
import SimilarAnswers from "./SimilarAnswers";
import VerdictNote from "./VerdictNote";
import OutcomeActions, { KeyHint, OutcomeIcon } from "./OutcomeActions";

const dateFormat = new Intl.DateTimeFormat(undefined, { month: "long", day: "numeric", year: "numeric" });

function MoveButton({ label, keys, icon, onClick, disabled }) {
  return <Tooltip content={<KeyHint keys={keys}>{label}</KeyHint>}>
    <Button variant="ghost" size="icon" aria-label={label} disabled={disabled} onClick={onClick}><HugeiconsIcon icon={icon} size={18} strokeWidth={1.6} aria-hidden="true" /></Button>
  </Tooltip>;
}

// Older answers can carry a typed name that is not a member. Keep it until someone picks a person.
function OwnerSelect({ projectId, uid, form, onEdit, disabled }) {
  const { data } = useApiResource(`/members/${projectId}`, uid);
  const members = (data?.members || []).filter((member) => member.role !== "viewer");
  const value = form.ownerId && members.some((member) => member.userId === form.ownerId) ? form.ownerId : form.owner ? "typed" : "none";
  const nameOf = (member) => member.name || member.email;
  return <div className="space-y-1.5">
    <p id="inbox-owner" className="text-[13px] leading-5">Owner</p>
    <Select value={value} disabled={disabled} onValueChange={(next) => {
      if (next === "typed") return;
      const member = members.find((entry) => entry.userId === next);
      onEdit(member ? { ownerId: member.userId, owner: nameOf(member).slice(0, 80) } : { ownerId: null, owner: "" });
    }}>
      <SelectTrigger aria-labelledby="inbox-owner" className="h-10 w-full rounded-lg bg-card" />
      <SelectContent>
        <SelectItem value="none">Nobody yet</SelectItem>
        {value === "typed" && <SelectItem value="typed">{form.owner}</SelectItem>}
        {members.map((member) => <SelectItem key={member.userId} value={member.userId}>{nameOf(member)}</SelectItem>)}
      </SelectContent>
    </Select>
  </div>;
}

function DueDate({ form, onEdit, disabled }) {
  const late = form.dueAt && daysUntil(form.dueAt) < 0;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const latest = new Date(today); latest.setFullYear(latest.getFullYear() + 2); latest.setDate(latest.getDate() - 1);
  return <div className="space-y-1.5">
    <p className="text-[13px] leading-5">Promised for</p>
    <DatePicker aria-label="Promised for" value={fromDay(form.dueAt)} onValueChange={(date) => onEdit({ dueAt: date ? toDay(date) : null })} placeholder="No date" disabled={disabled} calendarProps={{ disabled: { before: today, after: latest } }} className="w-full" />
    <p className={`text-xs leading-5 ${late ? "text-destructive" : "text-muted-foreground"}`}>{form.dueAt ? dueText(form.dueAt) : !disabled && "Goes with a planned answer. The reporter sees it too."}</p>
  </div>;
}

export default function InboxDetail({ item, fields, projectId, uid, canEdit = true, form, onEdit, onChoose, onSave, onDismiss, onBack, onMove, first, last }) {
  const scroller = useRef(null);
  useEffect(() => { if (scroller.current) scroller.current.scrollTop = 0; }, [item._id]);
  const { primary, facts, timestamp } = inboxResponse(item, fields);
  const state = stateOf(item);
  const saved = savedOutcome(item);
  const changed = state !== "open" && (form.note.trim() !== saved.note || ["owner", "ownerId", "dueAt"].some((key) => (form[key] || null) !== (saved[key] || null)));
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
    <div ref={scroller} className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className="grid min-h-full @3xl:grid-cols-[minmax(0,1fr)_260px]">
        <div className="min-w-0 space-y-8 px-5 py-6 lg:px-8 lg:py-8">
          {primary ? <div className="space-y-2">
            <p className="text-xs text-muted-foreground">{primary.label}</p>
            <blockquote className="max-w-2xl whitespace-pre-wrap break-words font-heading text-xl leading-[1.4] font-semibold tracking-[-0.022em] text-pretty">{primary.value}</blockquote>
          </div> : <p className="text-sm text-muted-foreground">This response has no answers.</p>}
          <div className="max-w-2xl space-y-5">
            <Pins pins={item.pins} title={primary?.value} />
            <VerdictNote item={item} />
            {item.proposal && <Proposal proposal={item.proposal} onUse={canEdit ? () => onEdit({ note: item.proposal.note }) : undefined} onDismiss={onDismiss} />}
            {state !== "open" && <div className="flex flex-wrap items-center gap-2 text-sm">
              <OutcomeIcon state={state} /><span>{outcomeLabels[state]}</span>
              <span className="text-muted-foreground">{dateFormat.format(new Date(item.outcome.decidedAt))}{replied ? `. Reply sent ${dateFormat.format(new Date(replied))}` : ""}</span>
              {canEdit && <Button variant="ghost" className="ms-auto" onClick={() => onChoose("open")}>Reopen</Button>}
            </div>}
            {canEdit ? <FormField as="textarea" label="Note" rows={4} maxLength={1000} value={form.note} onChange={(event) => onEdit({ note: event.target.value })} />
              : form.note && <div className="space-y-1"><p className="text-xs text-muted-foreground">Note</p><p className="whitespace-pre-wrap break-words text-sm leading-6">{form.note}</p></div>}
            {canEdit && item.canReply && !replied && <Checkbox checked={form.send} onCheckedChange={(send) => onEdit({ send })} label="Send this reply" description="Choosing Fixed emails your note to the reporter. An email can’t be unsent." />}
            {state === "open" && <SimilarAnswers item={item} projectId={projectId} uid={uid} canEdit={canEdit} note={form.note} onUse={(note) => onEdit({ note })} />}
          </div>
        </div>
        <div className="min-w-0 space-y-6 border-border px-5 py-6 max-@3xl:border-t lg:px-8 @3xl:border-s @3xl:px-5 @3xl:py-8">
          <OwnerSelect projectId={projectId} uid={uid} form={form} onEdit={onEdit} disabled={!canEdit} />
          {["open", "planned"].includes(state) && <DueDate form={form} onEdit={onEdit} disabled={!canEdit} />}
          {facts.length > 0 && <dl className="space-y-4">{facts.map((answer) => <div key={answer.id} className="min-w-0 space-y-1"><dt className="text-xs text-muted-foreground">{answer.label}</dt><dd className="whitespace-pre-wrap break-words text-sm leading-6">{answer.value}</dd></div>)}</dl>}
          {item.issues?.length > 0 && <div className="space-y-2"><p className="text-xs text-muted-foreground">Linked issues</p><IssueTags issues={item.issues} projectId={projectId} /></div>}
          <ReportContext item={item} projectId={projectId} uid={uid} />
        </div>
      </div>
    </div>
    {canEdit ? <footer className="flex shrink-0 flex-wrap items-center gap-3 border-t border-border px-5 py-3 lg:px-8">
      <OutcomeActions current={state} sending={form.send} onChoose={onChoose} />
      {changed && !form.send && <Button onClick={onSave}>Save changes</Button>}
    </footer> : <footer className="shrink-0 border-t border-border px-5 py-4 text-[13px] text-muted-foreground lg:px-8">You can read this project. Ask its owner for editor access to answer.</footer>}
  </>;
}
