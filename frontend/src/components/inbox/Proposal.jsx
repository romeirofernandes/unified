import { Button } from "@/components/ui/button";
import { outcomeLabels } from "@/lib/inbox";
import { OutcomeIcon } from "./OutcomeActions";

/** An answer suggested from a code editor. Accepting only fills in the form. */
export default function Proposal({ proposal, onUse, onDismiss, pending }) {
  return <section aria-label="Suggested answer" className="space-y-2 rounded-lg border border-border bg-background p-4">
    <p className="flex items-center gap-2 text-sm"><OutcomeIcon state={proposal.state} /><span className="font-medium">{outcomeLabels[proposal.state]}</span><span className="truncate text-[13px] text-muted-foreground">suggested by {proposal.by}</span></p>
    <p className="whitespace-pre-wrap break-words text-sm leading-6">{proposal.note}</p>
    {onUse && <div className="flex gap-2 pt-1"><Button variant="secondary" size="compact" onClick={onUse}>Use this note</Button><Button variant="ghost" size="compact" loading={pending} onClick={onDismiss}>Dismiss</Button></div>}
  </section>;
}
