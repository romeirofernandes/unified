import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ErrorMessage } from "@/components/shared/PageState";
import { useApiResource } from "@/hooks/use-api-resource";
import { apiRequest } from "@/lib/api";
import { outcomeLabels } from "@/lib/inbox";
import { OutcomeIcon } from "./OutcomeActions";

/** What the team told people who said something like this before. */
export default function SimilarAnswers({ item, projectId, uid, canEdit, onUse }) {
  const { data } = useApiResource(`/insights/${projectId}/similar/${item._id}`, uid);
  const [pending, setPending] = useState(false);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const matches = data?.matches || [];
  if (!matches.length) return null;
  async function write() {
    setPending(true); setError("");
    try {
      const result = await apiRequest(`/insights/${projectId}/draft/${item._id}`, { uid, method: "POST", body: {}, signal: AbortSignal.timeout(45000) });
      setDraft(result); onUse(result.note);
    } catch (error) { setError(error.message); }
    finally { setPending(false); }
  }
  return <section aria-label="Similar answers" className="space-y-3 border-t border-border pt-6">
    <div className="flex min-h-8 flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-medium">You’ve answered this before</h3>
      {canEdit && <Button variant="secondary" size="compact" loading={pending} onClick={write}>Draft a reply</Button>}
    </div>
    <ErrorMessage>{error}</ErrorMessage>
    {draft && <p role="status" className="text-[13px] leading-5 text-muted-foreground">Drafted as {outcomeLabels[draft.state].toLowerCase()}. {draft.reason} Check the note, then choose an outcome.</p>}
    <ul className="divide-y divide-border">{matches.slice(0, 3).map((match) => <li key={match._id} className="grid gap-1 py-3 first:pt-0">
      <p className="line-clamp-2 break-words text-[13px] leading-5 text-muted-foreground">{match.text}</p>
      <div className="flex items-start gap-2 text-sm leading-6"><span className="mt-1"><OutcomeIcon state={match.outcome.state} /></span><p className="min-w-0 flex-1 break-words"><span className="sr-only">{outcomeLabels[match.outcome.state]}: </span>{match.outcome.note || outcomeLabels[match.outcome.state]}</p>{canEdit && match.outcome.note && <Button variant="ghost" size="compact" onClick={() => onUse(match.outcome.note)}>Use</Button>}</div>
      {match.verdict?.answer === "no" && <p className="ps-6 text-xs leading-5 text-destructive">This fix didn’t work for them</p>}
    </li>)}</ul>
  </section>;
}
