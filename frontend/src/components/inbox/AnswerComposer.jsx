import { useId } from "react";
import { DatePicker } from "@/components/ui/date-picker";
import { Checkbox } from "@/components/motion/checkbox";
import { Button } from "@/components/ui/button";
import { Select, SelectTrigger, SelectContent, SelectItem } from "@/components/ui/select";
import { useApiResource } from "@/hooks/use-api-resource";
import { daysUntil, dueText, fromDay, toDay } from "@/lib/duration";
import { outcomeLabels, savedOutcome, stateOf } from "@/lib/inbox";
import OutcomeActions, { OutcomeIcon } from "./OutcomeActions";

const date = new Intl.DateTimeFormat(undefined, { month: "long", day: "numeric", year: "numeric" });

// Older answers can carry a typed name that is not a member. Keep it until someone picks a person.
function OwnerSelect({ projectId, uid, form, onEdit }) {
  const id = useId();
  const { data } = useApiResource(`/members/${projectId}`, uid);
  const members = (data?.members || []).filter((member) => member.role !== "viewer");
  const value = form.ownerId && members.some((member) => member.userId === form.ownerId) ? form.ownerId : form.owner ? "typed" : "none";
  const nameOf = (member) => member.name || member.email;
  return <div className="min-w-0 sm:w-44">
    <span id={id} className="sr-only">Owner</span>
    <Select value={value} onValueChange={(next) => {
      if (next === "typed") return;
      const member = members.find((entry) => entry.userId === next);
      onEdit(member ? { ownerId: member.userId, owner: nameOf(member).slice(0, 80) } : { ownerId: null, owner: "" });
    }}>
      <SelectTrigger aria-labelledby={id} className="h-10 w-full min-w-0 rounded-lg bg-card" />
      <SelectContent>
        <SelectItem value="none">No owner</SelectItem>
        {value === "typed" && <SelectItem value="typed">{form.owner}</SelectItem>}
        {members.map((member) => <SelectItem key={member.userId} value={member.userId}>{nameOf(member)}</SelectItem>)}
      </SelectContent>
    </Select>
  </div>;
}

function DueDate({ form, onEdit }) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const latest = new Date(today); latest.setFullYear(latest.getFullYear() + 2); latest.setDate(latest.getDate() - 1);
  return <DatePicker label="Promised for" className="min-w-0 sm:w-44" value={fromDay(form.dueAt)} onValueChange={(day) => onEdit({ dueAt: day ? toDay(day) : null })} placeholder="Promise a date" min={today} max={latest} />;
}

/** Everything that makes up an answer in one place: the words, who has it, by when, and the decision. */
export default function AnswerComposer({ item, projectId, uid, form, onEdit, onChoose, onSave }) {
  const id = useId();
  const state = stateOf(item);
  const saved = savedOutcome(item);
  const replied = item.outcome?.notifiedAt;
  const changed = state !== "open" && (form.note.trim() !== saved.note || ["owner", "ownerId", "dueAt"].some((key) => (form[key] || null) !== (saved[key] || null)));
  const dated = ["open", "planned"].includes(state);
  return <div className="rounded-xl border border-border bg-background transition-[border-color,box-shadow] focus-within:border-foreground/25">
    <div className="flex min-h-10 flex-wrap items-center gap-x-2 gap-y-1 px-4 pt-3">
      {state !== "open" && <OutcomeIcon state={state} />}
      <label htmlFor={id} className="text-[13px] leading-5">{state === "open" ? "Note" : <>{outcomeLabels[state]}<span className="sr-only"> note</span></>}</label>
      {state !== "open" && <p className="text-[13px] leading-5 text-muted-foreground">{date.format(new Date(item.outcome.decidedAt))}{replied ? `. Reply sent ${date.format(new Date(replied))}` : ""}</p>}
      {state !== "open" && <Button variant="ghost" size="compact" className="ms-auto -me-2" onClick={() => onChoose("open")}>Reopen</Button>}
    </div>
    <textarea id={id} rows={3} maxLength={1000} value={form.note} onChange={(event) => onEdit({ note: event.target.value })} placeholder="What should they know?" className="block max-h-60 min-h-20 w-full resize-none bg-transparent px-4 pt-1 pb-3 text-base leading-6 outline-none field-sizing-content placeholder:text-muted-foreground sm:text-sm sm:leading-6" />
    {item.canReply && !replied && <div className="px-4 pb-3"><Checkbox checked={form.send} onCheckedChange={(send) => onEdit({ send })} label="Send this reply" description="Choosing Fixed emails your note to the reporter. An email can’t be unsent." /></div>}
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border p-3">
      <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
        <OwnerSelect projectId={projectId} uid={uid} form={form} onEdit={onEdit} />
        {dated && <DueDate form={form} onEdit={onEdit} />}
        {dated && form.dueAt && <p className={`px-1 text-xs leading-4 max-sm:col-span-2 ${daysUntil(form.dueAt) < 0 ? "text-destructive" : "text-muted-foreground"}`}>{dueText(form.dueAt)}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
        {changed && !form.send && <Button onClick={onSave}>Save changes</Button>}
        <OutcomeActions current={state} sending={form.send} onChoose={onChoose} />
      </div>
    </div>
  </div>;
}
