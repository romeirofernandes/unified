import { useEffect, useRef } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, ArrowLeft02Icon, ArrowUp01Icon } from "@hugeicons/core-free-icons";
import IssueTags from "@/components/feedback/IssueTags";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { ago } from "@/lib/duration";
import { inboxResponse, outcomeLabels, stateOf } from "@/lib/inbox";
import AnswerComposer from "./AnswerComposer";
import Pins from "./Pins";
import Proposal from "./Proposal";
import ReportContext from "./ReportContext";
import SimilarAnswers from "./SimilarAnswers";
import VerdictNote from "./VerdictNote";
import { KeyHint, OutcomeIcon } from "./OutcomeActions";

const dateFormat = new Intl.DateTimeFormat(undefined, { month: "long", day: "numeric", year: "numeric" });

function MoveButton({ label, keys, icon, onClick, disabled }) {
  return <Tooltip content={<KeyHint keys={keys}>{label}</KeyHint>}>
    <Button variant="ghost" size="icon" aria-label={label} disabled={disabled} onClick={onClick}><HugeiconsIcon icon={icon} size={18} strokeWidth={1.6} aria-hidden="true" /></Button>
  </Tooltip>;
}

/** What a viewer sees in place of the form. */
function GivenAnswer({ item, state }) {
  return <div className="space-y-2 rounded-xl border border-border bg-background p-4">
    <p className="flex flex-wrap items-center gap-2 text-sm"><OutcomeIcon state={state} /><span className="font-medium">{outcomeLabels[state]}</span><span className="text-[13px] text-muted-foreground">{dateFormat.format(new Date(item.outcome.decidedAt))}{item.outcome.owner ? ` by ${item.outcome.owner}` : ""}</span></p>
    {item.outcome.note && <p className="whitespace-pre-wrap break-words text-sm leading-6">{item.outcome.note}</p>}
  </div>;
}

export default function InboxDetail({ item, fields, projectId, uid, canEdit = true, form, onEdit, onChoose, onSave, onDismiss, onBack, onMove, position = { index: 0, total: 1 }, last }) {
  const scroller = useRef(null);
  useEffect(() => { if (scroller.current) scroller.current.scrollTop = 0; }, [item._id]);
  const { primary, facts, timestamp } = inboxResponse(item, fields);
  const state = stateOf(item);
  const aside = item.issues?.length > 0 || item.context || item.hasScreenshot;
  return <>
    <header className="flex min-h-12 shrink-0 items-center gap-2 border-b border-border px-2 lg:ps-8">
      <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Back to responses" onClick={onBack}><HugeiconsIcon icon={ArrowLeft02Icon} size={18} strokeWidth={1.6} aria-hidden="true" /></Button>
      <p className="min-w-0 flex-1 truncate text-xs tabular-nums text-muted-foreground">{timestamp > 0 ? <><time dateTime={new Date(timestamp).toISOString()}>{dateFormat.format(timestamp)}</time>{state === "open" && ago(timestamp) !== "Just now" && `, waiting ${ago(timestamp)}`}</> : "Date unavailable"}</p>
      <p className="shrink-0 text-xs tabular-nums text-muted-foreground max-sm:sr-only">{position.index + 1} of {position.total}</p>
      <div className="flex shrink-0">
        <MoveButton label="Previous response" keys="K" icon={ArrowUp01Icon} disabled={position.index <= 0} onClick={() => onMove(-1)} />
        <MoveButton label="Next response" keys="J" icon={ArrowDown01Icon} disabled={last} onClick={() => onMove(1)} />
      </div>
    </header>
    {/* On a phone the words and the answer scroll together. On a wide screen the answer stays at the bottom. */}
    <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain lg:flex lg:flex-col lg:overflow-hidden">
      <div className="@container lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
        <div className={`min-h-full motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200 ${aside ? "grid @3xl:grid-cols-[minmax(0,1fr)_260px]" : ""}`}>
          <div className="min-w-0 space-y-8 px-5 py-6 lg:px-8 lg:py-8">
            {primary ? <div className="space-y-2">
              <p className="text-[13px] leading-5 text-muted-foreground">{primary.label}</p>
              <blockquote className="max-w-2xl whitespace-pre-wrap break-words font-heading text-2xl leading-[1.35] font-semibold tracking-[-0.022em] text-pretty">{primary.value}</blockquote>
            </div> : <p className="text-sm text-muted-foreground">This response has no answers.</p>}
            {facts.length > 0 && <dl className="flex max-w-2xl flex-wrap gap-x-10 gap-y-4">{facts.map((answer) => <div key={answer.id} className="min-w-0 space-y-1"><dt className="text-xs leading-4 text-muted-foreground">{answer.label}</dt><dd className="whitespace-pre-wrap break-words text-sm leading-6">{answer.value}</dd></div>)}</dl>}
            <div className="max-w-2xl space-y-6 empty:hidden">
              <Pins pins={item.pins} title={primary?.value} />
              <VerdictNote item={item} />
              {item.proposal && <Proposal proposal={item.proposal} onUse={canEdit ? () => onEdit({ note: item.proposal.note }) : undefined} onDismiss={onDismiss} />}
              {!canEdit && state !== "open" && <GivenAnswer item={item} state={state} />}
              {state === "open" && <SimilarAnswers item={item} projectId={projectId} uid={uid} canEdit={canEdit} note={form.note} onUse={(note) => onEdit({ note })} />}
            </div>
          </div>
          {aside && <div className="min-w-0 space-y-6 border-border px-5 py-6 max-@3xl:border-t lg:px-8 @3xl:border-s @3xl:px-5 @3xl:py-8">
            {item.issues?.length > 0 && <div className="space-y-2"><p className="text-xs text-muted-foreground">Linked issues</p><IssueTags issues={item.issues} projectId={projectId} /></div>}
            <ReportContext item={item} projectId={projectId} uid={uid} />
          </div>}
        </div>
      </div>
      {canEdit ? <div className="shrink-0 p-3 lg:px-4 lg:pb-4"><AnswerComposer item={item} projectId={projectId} uid={uid} form={form} onEdit={onEdit} onChoose={onChoose} onSave={onSave} /></div>
        : <p className="shrink-0 border-t border-border px-5 py-4 text-[13px] text-muted-foreground lg:px-8">You can read this project. Ask its owner for editor access to answer.</p>}
    </div>
  </>;
}
