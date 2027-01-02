import { useId, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft02Icon } from "@hugeicons/core-free-icons";
import FormField from "@/components/shared/FormField";
import { ErrorMessage, LoadError } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { apiRequest } from "@/lib/api";

export default function NewFix({ projectId, uid, board, configured, busy, issueId, onIssue, onStarted, onBack }) {
  const [acceptance, setAcceptance] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const guard = useRef(false);
  const selectId = useId();
  const issues = (board.data || []).filter((issue) => !issue.deleted && issue.status !== "done");
  const issue = issues.find((item) => item._id === issueId);
  const blocked = !configured ? "GitHub isn’t available on this server right now." : busy ? "Another fix is running. You can start this one when it’s done." : "";
  async function assess(event) {
    event.preventDefault();
    if (guard.current) return;
    guard.current = true; setPending(true); setError("");
    try { onStarted(await apiRequest(`/pull-requests/${projectId}/runs`, { uid, method: "POST", body: { issueId, acceptance } })); }
    catch (error) { setError(error.message); }
    finally { guard.current = false; setPending(false); }
  }
  return <>
    <header className="flex min-h-12 shrink-0 items-center gap-2 border-b border-border px-2 lg:ps-8"><Button variant="ghost" size="icon" className="lg:hidden" aria-label="Back to fixes" onClick={onBack}><HugeiconsIcon icon={ArrowLeft02Icon} size={18} strokeWidth={1.6} aria-hidden="true" /></Button><p className="text-[13px]">New fix</p></header>
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className="mx-auto max-w-lg px-5 py-8 lg:py-14">
        <h2 className="font-heading text-2xl leading-8 font-semibold tracking-[-0.022em] text-balance">What should we fix?</h2>
        <p className="mt-1.5 text-sm leading-6 text-pretty text-muted-foreground">Pick an issue and say what fixed looks like. We’ll read your code, split bigger changes into steps, and open a draft pull request if it’s a good fit. Nothing is merged without you.</p>
        {board.error ? <div className="mt-8"><LoadError onRetry={board.reload}>{board.error}</LoadError></div> : <form onSubmit={assess} className="mt-8 space-y-5">
          <div className="space-y-1.5">
            <p id={selectId} className="text-[13px] leading-5">Issue</p>
            <Select value={issue ? issueId : ""} disabled={pending || board.loading || !issues.length} onValueChange={(value) => { setError(""); onIssue(value); }}>
              <SelectTrigger aria-labelledby={selectId} placeholder={board.loading ? "Loading issues" : issues.length ? "Choose from your workbench" : "No open issues"} className="h-10 w-full rounded-lg bg-card" />
              <SelectContent>{issues.map((item) => <SelectItem key={item._id} value={item._id}>{item.title}</SelectItem>)}</SelectContent>
            </Select>
            {issue?.description && <p className="break-words pt-1 text-[13px] leading-5 text-muted-foreground">{issue.description}</p>}
          </div>
          <div className="space-y-1.5">
            <FormField as="textarea" label="Expected result" rows={4} maxLength={4000} minLength={20} required value={acceptance} disabled={pending} onChange={(event) => setAcceptance(event.target.value)} placeholder="The export button shows on phones and opens the same menu as on a laptop." />
            <p className="text-xs leading-5 text-muted-foreground">A sentence or two is enough. Say how you’d check it.</p>
          </div>
          <ErrorMessage>{error}</ErrorMessage>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><Button type="submit" loading={pending} disabled={!!blocked || !issue || acceptance.trim().length < 20}>Assess this issue</Button>{blocked && <p role="status" className="min-w-0 flex-1 text-xs leading-5 text-muted-foreground">{blocked}</p>}</div>
        </form>}
      </div>
    </div>
  </>;
}
